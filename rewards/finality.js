/**
 * @fileoverview
 * When a block became final, for the ends of a window of time. A reward
 * counts in the period in which its block became final, not the one in
 * which the block was made, the owner's rule of accounting (CLAUDE.md): a
 * block made a few seconds before midnight on December 31 can become final
 * only after it, and its reward then counts in the next year.
 *
 * How the chain tells it: X1's validators vote on its blocks, and each
 * vote, an instruction of the vote program, names the voter's root, the
 * newest slot that validator has finalized. A slot is final once
 * validators holding more than two thirds of the stake have finalized it,
 * so the slots final as of a block are those up to the newest slot that
 * validators holding more than two thirds of the stake had finalized by
 * the votes the block carries, each such validator's vote naming that slot,
 * or a later one, as its root (`supermajorityRoot`); when a block's votes
 * hold no more than two thirds of the stake, its parent's votes are read,
 * and so back. In each of five blocks read on 2026-12-15, validators
 * holding 99.95% of X1's stake or more named the root 32 slots, about 12
 * seconds, before the block, and the rest roots 33 to 36 slots before it. The chain
 * gives each validator's stake only for the current epoch
 * (`getVoteAccounts`), so each vote is weighed by its validator's stake
 * now; other weights can only pick another of the roots the votes name,
 * which in those blocks moves the answer back by 4 slots at most.
 *
 * The slots final by a moment are those final as of the newest block made
 * at or before it, found by halving the slots of the epoch the moment falls
 * in, a moment after the end of epoch 16, since after X1's early epochs a
 * block's time is never before its parent's (`cutOff`). A moment a minute
 * or more after the newest final block's time is taken as not yet come:
 * the chain's newest block, about 12 seconds ahead of its newest final
 * one, is still before it, so every block final when the run reads it is
 * final by that moment. A moment no final block has passed yet, but less
 * than a minute after the newest one, the chain's newest blocks, not yet
 * final, may have passed, so the slots final by it are not yet known, and
 * the read stops. The time a slot became final is that of the first block
 * whose votes finalize it (`finalizedAt`).
 */

import { FINALIZED, askAgain, blockSeconds } from "./chain-requests.js";
import { clockText } from "../settings/time-zone.js";

/** How many blocks back, each its child's parent, the slots final as of a block are looked for, when a block's votes hold no more than two thirds of the stake. */
const PARENTS_LOOKED_AT = 32;

/** How many blocks a search for the block that finalized a slot reads first; each read after it, twice as many as the one before. */
const FIRST_SEARCH_BLOCKS = 64;

/** The most blocks one getBlocksWithLimit request gives, on Solana, whose code X1 runs. */
const MOST_BLOCKS = 500000;

/** How far after the newest final block's time a moment must come to be taken as not yet come, in seconds: a minute, five times the 12 seconds a block took to become final on X1. */
const NOT_YET_COME_SECONDS = 60;

/**
 * The votes a block carries that name a root: one for each vote
 * instruction, of a transaction that did not fail, whose tower names one.
 * A `towersync` vote, the kind every X1 vote was on 2026-12-15, names it in
 * its `towerSync`; the votes before it, in their `voteStateUpdate`.
 *
 * @param {Object} block - The block, as getParsedBlock gives it
 * @returns {Array<{voteAccount: string, root: number}>} The votes
 */
export function votesIn(block) {
  const votes = [];
  for (const { meta, transaction } of block.transactions) {
    if (meta?.err !== null) continue;
    for (const instruction of transaction.message.instructions) {
      const info =
        instruction.program === "vote" ? instruction.parsed?.info : null;
      const root = (info?.towerSync ?? info?.voteStateUpdate)?.root;
      if (root !== undefined && root !== null) {
        votes.push({ voteAccount: info.voteAccount, root: Number(root) });
      }
    }
  }
  return votes;
}

/**
 * The newest slot that validators holding more than two thirds of the
 * stake have finalized, by their votes: each vote account's newest root,
 * weighed by its stake.
 *
 * @param {Array<{voteAccount: string, root: number}>} votes - The votes (`votesIn`)
 * @param {Map<string, bigint>} stakes - Each vote account's stake, in lamports; their sum is the whole stake
 * @returns {?number} The slot, or null when the votes hold no more than two thirds of the stake
 */
export function supermajorityRoot(votes, stakes) {
  let total = 0n;
  for (const stake of stakes.values()) total += stake;
  const newest = new Map();
  for (const { voteAccount, root } of votes) {
    const known = newest.get(voteAccount);
    if (known === undefined || root > known) newest.set(voteAccount, root);
  }
  const byRoot = [...newest]
    .map(([voteAccount, root]) => ({
      root,
      stake: stakes.get(voteAccount) ?? 0n,
    }))
    .sort((a, b) => b.root - a.root);
  let held = 0n;
  for (const { root, stake } of byRoot) {
    held += stake;
    if (held * 3n > total * 2n) return root;
  }
  return null;
}

/**
 * Reads when blocks became final, asking the chain once for each block's
 * votes, the stakes, and each moment's newest final slot.
 *
 * @param {import('@solana/web3.js').Connection} connection - The X1 connection
 * @param {boolean} verbose - Whether to log each step
 * @param {Object} epochs - The epochs, as the reading knows them
 * @param {number} epochs.newest - The newest epoch completed
 * @param {function(number): Promise<number>} epochs.lastEndingBy - The newest epoch, from 16 on, whose end is at or before a moment
 * @param {function(number): Promise<number>} epochs.firstBlockOf - The slot of an epoch's first block
 * @returns {{cutOff: function(number): Promise<{block: ?number, final: number}>,
 *   finalizedAt: function(number, number): Promise<{block: number, seconds: number}>}} The reads
 */
export function finalityReader(connection, verbose, epochs) {
  let stakes = null;
  const finals = new Map();
  const cutOffs = new Map();

  const stakesNow = () => {
    stakes ??= askAgain(
      async () => {
        const accounts = await connection.getVoteAccounts(FINALIZED);
        return new Map(
          [...accounts.current, ...accounts.delinquent].map((account) => [
            account.votePubkey,
            BigInt(account.activatedStake),
          ]),
        );
      },
      "getVoteAccounts",
      verbose,
    );
    return stakes;
  };

  const parsedBlock = async (slot) => {
    const block = await askAgain(
      () =>
        connection.getParsedBlock(slot, {
          commitment: FINALIZED,
          maxSupportedTransactionVersion: 0,
          transactionDetails: "full",
          rewards: false,
        }),
      `getBlock for slot ${slot}`,
      verbose,
    );
    if (block === null) {
      throw new Error(
        `The chain gives no block at slot ${slot}, so the slots final as of it are unknown`,
      );
    }
    return block;
  };

  const rootAsOf = async (slot) => {
    let block = slot;
    for (let parents = 0; parents <= PARENTS_LOOKED_AT; parents += 1) {
      const parsed = await parsedBlock(block);
      const root = supermajorityRoot(votesIn(parsed), await stakesNow());
      if (root !== null) {
        if (verbose) console.log(`Slots final as of block ${slot}: to ${root}`);
        return root;
      }
      block = Number(parsed.parentSlot);
    }
    throw new Error(
      `The votes in block ${slot}, and in each of the ${PARENTS_LOOKED_AT} blocks before it, hold no more than two thirds of the stake, so the slots final as of it are unknown`,
    );
  };

  /** The newest slot final as of a block. */
  const finalAt = (slot) => {
    if (!finals.has(slot)) finals.set(slot, rootAsOf(slot));
    return finals.get(slot);
  };

  /** The newest block at or before a moment, from block `low`, made by then, to slot `high`, from which every block is made after. */
  const lastBlockBy = async (seconds, low, high) => {
    let by = low;
    let after = high;
    while (after - by > 1) {
      const middle = Math.floor((by + after) / 2);
      const [found] = await askAgain(
        () => connection.getBlocksWithLimit(middle, 1, FINALIZED),
        `getBlocksWithLimit from slot ${middle}`,
        verbose,
      );
      const block = found === undefined ? after : Number(found);
      if (block >= after) after = middle;
      else if (
        (await blockSeconds(connection, block, `slot ${block}`, verbose)) <=
        seconds
      ) {
        by = block;
      } else after = block;
    }
    return by;
  };

  const findCutOff = async (seconds) => {
    const epoch = (await epochs.lastEndingBy(seconds)) + 1;
    let high;
    if (epoch <= epochs.newest) {
      high = await epochs.firstBlockOf(epoch + 1);
    } else {
      high = Number(
        await askAgain(() => connection.getSlot(FINALIZED), "getSlot", verbose),
      );
      const newestSeconds = await blockSeconds(
        connection,
        high,
        "the newest final block",
        verbose,
      );
      if (newestSeconds <= seconds) {
        if (seconds - newestSeconds < NOT_YET_COME_SECONDS) {
          throw new Error(
            `No final block has passed ${clockText("UTC", seconds)} UTC yet, but the chain's newest blocks may have, so the slots final by then are not yet known: run again in a minute`,
          );
        }
        return { block: null, final: Infinity };
      }
    }
    const block = await lastBlockBy(
      seconds,
      await epochs.firstBlockOf(epoch),
      high,
    );
    return { block, final: await finalAt(block) };
  };

  /** The first of the blocks whose votes finalize a slot, given that the last does and the one before the first does not. */
  const firstFinalizing = async (slot, blocks) => {
    let before = -1;
    let at = blocks.length - 1;
    while (at - before > 1) {
      const middle = Math.floor((before + at) / 2);
      if ((await finalAt(blocks[middle])) >= slot) at = middle;
      else before = middle;
    }
    return blocks[at];
  };

  return {
    /**
     * The newest final block made at or before a moment, and the newest
     * slot final as of it, asked once for each moment.
     *
     * @param {number} seconds - The moment, in unix seconds, no earlier than the end of epoch 16
     * @returns {Promise<{block: ?number, final: number}>} The block, and the slot; or a null block
     *   and an Infinity slot for a moment not yet come, a minute or more after the newest final block
     * @throws {Error} When no final block has passed the moment yet but it comes less than a minute after
     *   the newest one; when the chain gives no block, or no time for a block, that the search reads;
     *   when the votes in the block found, and in each of the 32 blocks before it, hold no more than two
     *   thirds of the stake; or when a request fails three times
     */
    cutOff(seconds) {
      if (!cutOffs.has(seconds)) cutOffs.set(seconds, findCutOff(seconds));
      return cutOffs.get(seconds);
    },

    /**
     * When a slot became final: the first block after a given one whose
     * votes finalize it, and that block's time.
     *
     * @param {number} slot - The slot
     * @param {number} after - A block as of which the slot is not final
     * @returns {Promise<{block: number, seconds: number}>} The block, and its time, in unix seconds
     * @throws {Error} When no final block after it finalizes the slot yet, as while the block whose votes
     *   do is not final itself; when the chain gives no block, or no time for a block, that it reads; when
     *   a block's votes, and those of the 32 blocks before it, hold no more than two thirds of the stake;
     *   or when a request fails three times
     */
    async finalizedAt(slot, after) {
      let start = after + 1;
      for (
        let limit = FIRST_SEARCH_BLOCKS;
        ;
        limit = Math.min(limit * 2, MOST_BLOCKS)
      ) {
        const blocks = (
          await askAgain(
            () => connection.getBlocksWithLimit(start, limit, FINALIZED),
            `getBlocksWithLimit from slot ${start}`,
            verbose,
          )
        ).map(Number);
        if (blocks.length === 0) {
          throw new Error(
            `The chain gives no final block after slot ${start - 1} whose votes finalize slot ${slot}, so when it became final is unknown`,
          );
        }
        if ((await finalAt(blocks.at(-1))) >= slot) {
          const block = await firstFinalizing(slot, blocks);
          const seconds = await blockSeconds(
            connection,
            block,
            `the block that finalized slot ${slot}`,
            verbose,
          );
          return { block, seconds };
        }
        start = blocks.at(-1) + 1;
      }
    },
  };
}

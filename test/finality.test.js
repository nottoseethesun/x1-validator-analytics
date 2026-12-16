/**
 * Tests of rewards/finality.js: the votes a block carries, the slot that
 * validators holding more than two thirds of the stake have finalized, and
 * the reads of when blocks became final, against a stand-in connection
 * that answers from memory, so they ask nothing outside the computer.
 * @module test/finality.test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  finalityReader,
  supermajorityRoot,
  votesIn,
} from "../rewards/finality.js";

/**
 * A vote's transaction, as getParsedBlock gives it.
 *
 * @param {string} voteAccount - The voting account
 * @param {?Object} tower - Its tower, by the name the vote instruction gives it, such as `{towerSync: {root: 5n}}`
 * @param {*} [err=null] - The transaction's error, or null when it did not fail
 * @returns {Object} The transaction
 */
function vote(voteAccount, tower, err = null) {
  return {
    meta: { err },
    transaction: {
      message: {
        instructions: [
          {
            program: "vote",
            parsed: { type: "towersync", info: { voteAccount, ...tower } },
          },
        ],
      },
    },
  };
}

describe("votesIn", () => {
  it("takes each root a vote names, in its towerSync or its voteStateUpdate, as a number", () => {
    const block = {
      transactions: [
        vote("A", { towerSync: { root: 120n } }),
        vote("B", { voteStateUpdate: { root: 118 } }),
      ],
    };
    assert.deepEqual(votesIn(block), [
      { voteAccount: "A", root: 120 },
      { voteAccount: "B", root: 118 },
    ]);
  });

  it("leaves out a failed transaction's vote, one with no meta, one whose tower names no root, and any other program's instruction", () => {
    const other = {
      meta: { err: null },
      transaction: {
        message: {
          instructions: [{ program: "system", parsed: { info: {} } }],
        },
      },
    };
    const block = {
      transactions: [
        vote("A", { towerSync: { root: 120n } }, { InstructionError: [0, 1] }),
        { ...vote("B", { towerSync: { root: 119n } }), meta: null },
        vote("C", { towerSync: { root: null } }),
        vote("D", { vote: { slots: [121] } }),
        other,
      ],
    };
    assert.deepEqual(votesIn(block), []);
  });
});

describe("supermajorityRoot", () => {
  const stakes = new Map([
    ["A", 1n],
    ["B", 3n],
  ]);

  it("weighs each root by its validator's stake: the newest root that validators holding more than two thirds of it have reached", () => {
    const votes = [
      { voteAccount: "A", root: 100 },
      { voteAccount: "B", root: 90 },
    ];
    assert.equal(supermajorityRoot(votes, stakes), 90);
  });

  it("asks for more than two thirds of the stake, not two thirds exactly", () => {
    const even = new Map([
      ["A", 2n],
      ["B", 1n],
    ]);
    const votes = [
      { voteAccount: "A", root: 100 },
      { voteAccount: "B", root: 90 },
    ];
    assert.equal(supermajorityRoot(votes, even), 90);
    assert.equal(supermajorityRoot(votes.slice(0, 1), even), null);
  });

  it("counts each validator once, by its newest root", () => {
    const votes = [
      { voteAccount: "B", root: 100 },
      { voteAccount: "B", root: 80 },
    ];
    assert.equal(supermajorityRoot(votes, stakes), 100);
  });

  it("counts the whole stake, its validators that did not vote among it, and gives a vote with no stake no weight", () => {
    const votes = [
      { voteAccount: "A", root: 100 },
      { voteAccount: "Unstaked", root: 110 },
    ];
    assert.equal(supermajorityRoot(votes, stakes), null);
    assert.equal(supermajorityRoot([], stakes), null);
  });
});

/**
 * A stand-in connection to a chain with a block at every slot from 0 to
 * `newest`, the newest final one, each made `1000 + slot` seconds after
 * 1970, in epochs of 100 slots; a validator holding all the stake votes in
 * each block, naming a root `lag` slots back, but in the blocks `unstaked`
 * names, whose one vote comes from an account with no stake.
 *
 * @param {Object} chain - The chain
 * @param {number} chain.newest - The newest final slot
 * @param {number} [chain.lag=32] - How many slots back each vote's root is
 * @param {Set<number>} [chain.unstaked=new Set()] - The blocks whose vote has no stake
 * @returns {{connection: Object, epochs: Object, asks: Object<string, number>}} The connection, the
 *   epochs as a reading knows them, and its requests by method
 */
function standInChain({ newest, lag = 32, unstaked = new Set() }) {
  const asks = {};
  const asked = (method) => {
    asks[method] = (asks[method] ?? 0) + 1;
  };
  const connection = {
    getVoteAccounts: async () => {
      asked("getVoteAccounts");
      return {
        current: [{ votePubkey: "Staked", activatedStake: 7n }],
        delinquent: [{ votePubkey: "Unstaked", activatedStake: 0n }],
      };
    },
    getParsedBlock: async (slot) => {
      asked("getParsedBlock");
      if (slot > newest) return null;
      const voter = unstaked.has(slot) ? "Unstaked" : "Staked";
      return {
        blockTime: BigInt(1000 + slot),
        parentSlot: BigInt(slot - 1),
        transactions: [
          vote(voter, { towerSync: { root: BigInt(slot - lag) } }),
        ],
      };
    },
    getBlocksWithLimit: async (start, limit) => {
      asked("getBlocksWithLimit");
      const first = Number(start);
      const count = Math.max(0, Math.min(limit, newest - first + 1));
      return Array.from({ length: count }, (_, index) => first + index);
    },
    getBlockTime: async (slot) => {
      asked("getBlockTime");
      return BigInt(1000 + Number(slot));
    },
    getSlot: async () => {
      asked("getSlot");
      return BigInt(newest);
    },
  };
  const epochs = {
    newest: Math.floor(newest / 100) - 1,
    lastEndingBy: async (seconds) =>
      Math.min(
        Math.floor((seconds - 1000) / 100) - 1,
        Math.floor(newest / 100) - 1,
      ),
    firstBlockOf: async (epoch) => epoch * 100,
  };
  return { connection, epochs, asks };
}

describe("finalityReader", () => {
  it("finds the newest block made by a moment, and the newest slot final as of it, asking the stakes and each block once", async () => {
    const { connection, epochs, asks } = standInChain({ newest: 1050 });
    const reader = finalityReader(connection, false, epochs);
    assert.deepEqual(await reader.cutOff(1555), { block: 555, final: 523 });
    assert.deepEqual(await reader.cutOff(1555), { block: 555, final: 523 });
    assert.equal(asks.getVoteAccounts, 1);
    assert.equal(asks.getParsedBlock, 1);
  });

  it("finds a moment in the current epoch, and takes one a minute or more after the newest final block as not yet come", async () => {
    const { connection, epochs } = standInChain({ newest: 1050 });
    const reader = finalityReader(connection, false, epochs);
    assert.deepEqual(await reader.cutOff(2049), { block: 1049, final: 1017 });
    assert.deepEqual(await reader.cutOff(2110), {
      block: null,
      final: Infinity,
    });
  });

  it("stops on a moment no final block has passed yet, less than a minute after the newest one, which the chain's newest blocks may have passed", async () => {
    const { connection, epochs } = standInChain({ newest: 1050 });
    const reader = finalityReader(connection, false, epochs);
    await assert.rejects(
      reader.cutOff(2050),
      /No final block has passed 1970-01-01 00:34:10 UTC yet, but the chain's newest blocks may have/,
    );
    await assert.rejects(
      reader.cutOff(2109),
      /No final block has passed 1970-01-01 00:35:09 UTC yet/,
    );
  });

  it("reads a block's parents when its votes hold no more than two thirds of the stake", async () => {
    const unstaked = new Set([555, 554]);
    const { connection, epochs } = standInChain({ newest: 1050, unstaked });
    const reader = finalityReader(connection, false, epochs);
    assert.deepEqual(await reader.cutOff(1555), { block: 555, final: 521 });
  });

  it("stops, naming the block, when neither it nor the 32 blocks before it carry votes that hold more than two thirds of the stake", async () => {
    const unstaked = new Set(Array.from({ length: 33 }, (_, i) => 555 - i));
    const { connection, epochs } = standInChain({ newest: 1050, unstaked });
    const reader = finalityReader(connection, false, epochs);
    await assert.rejects(reader.cutOff(1555), {
      message:
        "The votes in block 555, and in each of the 32 blocks before it, hold no more than two thirds of the stake, so the slots final as of it are unknown",
    });
  });

  it("finds the first block whose votes finalize a slot, and its time", async () => {
    const { connection, epochs } = standInChain({ newest: 1050 });
    const reader = finalityReader(connection, false, epochs);
    assert.deepEqual(await reader.finalizedAt(500, 505), {
      block: 532,
      seconds: 1532,
    });
  });

  it("reads twice as many blocks again when the first it reads finalize none", async () => {
    const { connection, epochs } = standInChain({ newest: 1050, lag: 100 });
    const reader = finalityReader(connection, false, epochs);
    assert.deepEqual(await reader.finalizedAt(500, 505), {
      block: 600,
      seconds: 1600,
    });
  });

  it("stops, naming the slot, when no final block after the one given finalizes it", async () => {
    const { connection, epochs } = standInChain({ newest: 1050 });
    const reader = finalityReader(connection, false, epochs);
    await assert.rejects(reader.finalizedAt(1040, 1045), {
      message:
        "The chain gives no final block after slot 1050 whose votes finalize slot 1040, so when it became final is unknown",
    });
  });

  it("stops, naming the slot, when the chain gives no block at it", async () => {
    const { connection, epochs } = standInChain({ newest: 1050 });
    connection.getParsedBlock = async () => null;
    const reader = finalityReader(connection, false, epochs);
    await assert.rejects(reader.cutOff(1555), {
      message:
        "The chain gives no block at slot 555, so the slots final as of it are unknown",
    });
  });
});

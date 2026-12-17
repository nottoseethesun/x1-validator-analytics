/**
 * A stand-in X1 json-rpc endpoint, served on this computer, for tests that
 * run x1-validator-fetch-total-earnings.js without the live chain.
 * @module test/helpers/stand-in-x1
 *
 * The script reaches X1 only through the endpoint its --rpc-url names, by
 * json-rpc over http. `startStandInX1` serves a stand-in of that endpoint on
 * a free local port and gives its url, so a test can run the script, in a
 * child process, against a chain whose answers the test controls. The
 * stand-in chain uses X1's 216,000 slots per epoch, with no shorter epochs
 * first, as its epoch schedule says, and pays the vote account the same
 * reward every epoch, at the first block of the next epoch, but in the
 * epochs a test says it answers with no reward, as X1's live endpoint
 * answers for an epoch before an account began or one it missed, and the
 * epochs a test says fail, as X1's epoch 15 does after its rollback. Its
 * block times count back from the time the test names at X1's 0.366
 * seconds per slot. A test may skip the first slots of an epoch, so its
 * first block comes later, as X1 skipped the first slot of four epochs,
 * and move the times of an epoch's blocks, as X1's rollback left the times
 * of its early epochs out of order. It answers the nine methods a run
 * calls, and gives a json-rpc error for any other; it gives the
 * account's credits for the last five epochs, as `getVoteAccounts` does.
 * Two validators vote on each block, as X1's do, each vote naming its
 * validator's root: the test's vote account, with a quarter of the stake,
 * 8 slots back, and another, with the rest, `finalityLag` slots back,
 * which decides the slots final as of the block; and each block also
 * carries a failed vote of the other's, naming the block itself, which
 * changes nothing on a chain. It records the commitment each request asks
 * for: the one it names, or, when it names none, `finalized`, json-rpc's
 * default, which web3.js leaves out of a request.
 * A test may also have it answer nothing at all, as a stalled endpoint
 * does, or stop in the middle of its answer, as an endpoint whose
 * connection hangs does.
 */

import http from "node:http";

/** Slots in an X1 epoch. */
export const SLOTS_PER_EPOCH = 216000;

/** Seconds per X1 slot. */
const SECONDS_PER_SLOT = 0.366;

/** The stand-in validator's identity. */
const NODE_PUBKEY = "StandInNode11111111111111111111111111111111";

/** The vote account that holds three quarters of the stand-in chain's stake. */
export const STAND_IN_VOTER = "StandinVoter1111111111111111111111111111111";

/** The vote program's id. */
const VOTE_PROGRAM = "Vote111111111111111111111111111111111111111";

/** The hash every block and vote names: base58 for 32 zero bytes. */
const HASH = "11111111111111111111111111111111";

/** The signature of every vote: base58 for 64 zero bytes. */
const SIGNATURE = "1".repeat(64);

/**
 * The chain's current slot: a thousand slots into its current epoch.
 *
 * @param {{currentEpoch: number}} chain - The chain's settings
 * @returns {number} The slot
 */
function currentSlot(chain) {
  return chain.currentEpoch * SLOTS_PER_EPOCH + 1000;
}

/**
 * Whether a slot is skipped: one of the first slots of an epoch that the
 * test skips.
 *
 * @param {{skippedEpochStarts: Object<number, number>}} chain - The chain's settings
 * @param {number} slot - The slot
 * @returns {boolean} Whether it is
 */
function isSkipped(chain, slot) {
  const epoch = Math.floor(slot / SLOTS_PER_EPOCH);
  return (
    slot - epoch * SLOTS_PER_EPOCH < (chain.skippedEpochStarts[epoch] ?? 0)
  );
}

/**
 * The first block at a slot or after it: the first slot not skipped.
 *
 * @param {Object} chain - The chain's settings
 * @param {number} slot - The slot
 * @returns {number} The block's slot
 */
function firstBlockFrom(chain, slot) {
  let block = slot;
  while (isSkipped(chain, block)) block += 1;
  return block;
}

/**
 * The block time of a slot, moved by the seconds the test moves its
 * epoch's blocks.
 *
 * @param {{currentEpoch: number, nowSeconds: number, epochShifts: Object<number, number>}} chain - The chain's settings
 * @param {number} slot - The slot
 * @returns {number} Its block time, in unix seconds
 */
function blockSeconds(chain, slot) {
  const shift = chain.epochShifts[Math.floor(slot / SLOTS_PER_EPOCH)] ?? 0;
  return Math.round(
    chain.nowSeconds - (currentSlot(chain) - slot) * SECONDS_PER_SLOT + shift,
  );
}

/**
 * The slot of an epoch's reward: that of the first block of the next epoch,
 * which ends the epoch.
 *
 * @param {Object} chain - The chain's settings
 * @param {number} epoch - The epoch
 * @returns {number} The reward's slot
 */
export function rewardSlot(chain, epoch) {
  return firstBlockFrom(chain, (epoch + 1) * SLOTS_PER_EPOCH);
}

/**
 * The block time of an epoch's reward.
 *
 * @param {Object} chain - The chain's settings
 * @param {number} epoch - The epoch
 * @returns {number} The reward's block time, in unix seconds
 */
export function rewardSeconds(chain, epoch) {
  return blockSeconds(chain, rewardSlot(chain, epoch));
}

/**
 * The time a slot became final on the stand-in chain: that of the first
 * block whose votes name, for the validator holding three quarters of the
 * stake, a root at or after it.
 *
 * @param {Object} chain - The chain's settings
 * @param {number} slot - The slot
 * @returns {number} The time, in unix seconds
 */
export function finalSeconds(chain, slot) {
  return blockSeconds(chain, firstBlockFrom(chain, slot + chain.finalityLag));
}

/**
 * The validators that vote on each block, with their stakes and how many
 * slots back each names its root.
 *
 * @param {{votePubkey: string, finalityLag: number}} chain - The chain's settings
 * @returns {Array<{votePubkey: string, stake: number, lag: number}>} The validators
 */
function voters(chain) {
  return [
    { votePubkey: chain.votePubkey, stake: 1, lag: 8 },
    { votePubkey: STAND_IN_VOTER, stake: 3, lag: chain.finalityLag },
  ];
}

/**
 * A vote's transaction, as getBlock gives it with jsonParsed.
 *
 * @param {string} voteAccount - The voting account
 * @param {number} root - The root its vote names
 * @param {number} seconds - The vote's time, in unix seconds
 * @param {?Object} err - The transaction's error, or null when it did not fail
 * @returns {Object} The transaction
 */
function voteTransaction(voteAccount, root, seconds, err) {
  const towerSync = { lockouts: [], root, hash: HASH, timestamp: seconds };
  return {
    transaction: {
      signatures: [SIGNATURE],
      message: {
        accountKeys: [],
        instructions: [
          {
            program: "vote",
            programId: VOTE_PROGRAM,
            parsed: {
              type: "towersync",
              info: { voteAccount, voteAuthority: voteAccount, towerSync },
            },
            stackHeight: null,
          },
        ],
        recentBlockhash: HASH,
      },
    },
    meta: {
      err,
      fee: 5000,
      preBalances: [],
      postBalances: [],
      status: err === null ? { Ok: null } : { Err: err },
    },
    version: "legacy",
  };
}

/**
 * Answers getBlock, with jsonParsed: a block's time, its parent, and its
 * votes; or a json-rpc error for a skipped slot, or one after the current.
 *
 * @param {Object} chain - The chain's settings
 * @param {number} slot - The slot
 * @returns {{result: Object}|{error: Object}} The answer's result, or its error
 */
function parsedBlock(chain, slot) {
  if (isSkipped(chain, slot) || slot > currentSlot(chain)) {
    return {
      error: {
        code: -32009,
        message: `Slot ${slot} was skipped, or missing in long-term storage`,
      },
    };
  }
  let parentSlot = slot - 1;
  while (isSkipped(chain, parentSlot)) parentSlot -= 1;
  const seconds = blockSeconds(chain, slot);
  const failed = { InstructionError: [0, { Custom: 0 }] };
  return {
    result: {
      blockHeight: slot,
      blockTime: seconds,
      blockhash: HASH,
      parentSlot,
      previousBlockhash: HASH,
      transactions: [
        ...voters(chain).map(({ votePubkey, lag }) =>
          voteTransaction(votePubkey, slot - lag, seconds, null),
        ),
        voteTransaction(STAND_IN_VOTER, slot, seconds, failed),
      ],
    },
  };
}

/**
 * Answers getInflationReward: the epoch's reward, or a json-rpc error for an
 * epoch the test says fails.
 *
 * @param {Array} params - The call's parameters
 * @param {Object} chain - The chain's settings
 * @returns {{result: *}|{error: Object}} The answer's result, or its error
 */
function inflationReward(params, chain) {
  const config = params[1];
  const epoch = typeof config === "number" ? config : config.epoch;
  if (epoch <= chain.failEpochsThrough || chain.failEpochs.includes(epoch)) {
    return {
      error: {
        code: -32004,
        message: `Block not available for epoch ${epoch}`,
      },
    };
  }
  if (epoch <= chain.noRewardThrough || chain.noRewardEpochs.includes(epoch))
    return { result: [null] };
  const reward = {
    epoch,
    effectiveSlot: rewardSlot(chain, epoch),
    amount: chain.rewardLamports,
    postBalance: 9000000000,
    commission: 10,
  };
  return { result: [reward] };
}

/**
 * Answers getBlocksWithLimit: the slots of the blocks from a slot on, as
 * many as asked, up to the current slot.
 *
 * @param {Object} chain - The chain's settings
 * @param {number} start - The first slot to look at
 * @param {number} limit - How many blocks to give
 * @returns {number[]} The blocks' slots
 */
function blocksFrom(chain, start, limit) {
  const blocks = [];
  for (
    let slot = firstBlockFrom(chain, start);
    blocks.length < limit && slot <= currentSlot(chain);
    slot = firstBlockFrom(chain, slot + 1)
  ) {
    blocks.push(slot);
  }
  return blocks;
}

/**
 * Answers getBlockTime: a json-rpc error for the first requests, as many as
 * the test says, and for a skipped slot, as X1's endpoint answers; else
 * the slot's block time.
 *
 * @param {Object} chain - The chain's settings
 * @param {number} slot - The slot
 * @returns {{result: number}|{error: Object}} The answer's result, or its error
 */
function blockTime(chain, slot) {
  chain.blockTimeAsks += 1;
  if (chain.blockTimeAsks <= chain.failBlockTimes) {
    return {
      error: {
        code: -32009,
        message: "The stand-in X1 endpoint fails getBlockTime",
      },
    };
  }
  if (isSkipped(chain, slot)) {
    return {
      error: {
        code: -32009,
        message: `Slot ${slot} was skipped, or missing in long-term storage`,
      },
    };
  }
  return { result: blockSeconds(chain, slot) };
}

/**
 * Answers one json-rpc call as the stand-in chain.
 *
 * @param {string} method - The json-rpc method
 * @param {Array} params - Its parameters
 * @param {Object} chain - The chain's settings
 * @returns {{result: *}|{error: Object}} The answer's result, or its error
 */
function answer(method, params, chain) {
  const slot = currentSlot(chain);
  switch (method) {
    case "getEpochInfo":
      return {
        result: {
          absoluteSlot: slot,
          blockHeight: slot,
          epoch: chain.currentEpoch,
          slotIndex: 1000,
          slotsInEpoch: SLOTS_PER_EPOCH,
          transactionCount: 1,
        },
      };
    case "getBalance":
      return { result: { context: { slot }, value: 5000000000 } };
    case "getVoteAccounts":
      return {
        result: {
          current: voters(chain).map(({ votePubkey, stake }) => ({
            votePubkey,
            nodePubkey: NODE_PUBKEY,
            activatedStake: stake,
            epochVoteAccount: true,
            epochCredits: [4, 3, 2, 1, 0].map((back) => [
              chain.currentEpoch - back,
              100 - back * 10,
              90 - back * 10,
            ]),
            commission: 10,
            lastVote: slot,
            rootSlot: slot,
          })),
          delinquent: [],
        },
      };
    case "getInflationReward":
      return inflationReward(params, chain);
    case "getEpochSchedule":
      return {
        result: {
          slotsPerEpoch: SLOTS_PER_EPOCH,
          leaderScheduleSlotOffset: SLOTS_PER_EPOCH,
          warmup: false,
          firstNormalEpoch: 0,
          firstNormalSlot: 0,
        },
      };
    case "getBlocksWithLimit":
      return { result: blocksFrom(chain, params[0], params[1]) };
    case "getBlockTime":
      return blockTime(chain, params[0]);
    case "getBlock":
      return parsedBlock(chain, params[0]);
    case "getSlot":
      return { result: slot };
    default:
      return {
        error: {
          code: -32601,
          message: `The stand-in X1 endpoint has no ${method}`,
        },
      };
  }
}

/**
 * Starts the stand-in endpoint on a free port of 127.0.0.1.
 *
 * @param {Object} options - The chain's settings
 * @param {string} options.votePubkey - The vote account the chain knows
 * @param {number} options.rewardLamports - The reward each epoch pays it, in lamports
 * @param {number} options.nowSeconds - The chain's current time, in unix seconds
 * @param {number} [options.currentEpoch=500] - The chain's current epoch
 * @param {number} [options.failEpochsThrough=-1] - The last of the early epochs whose reward query fails
 * @param {number[]} [options.failEpochs=[]] - Other epochs whose reward query fails
 * @param {number} [options.noRewardThrough=-1] - The last of the early epochs answered with no reward for the account
 * @param {number[]} [options.noRewardEpochs=[]] - Other epochs answered with no reward for the account
 * @param {number} [options.failBlockTimes=0] - How many getBlockTime requests, the first ones, it answers with an error: `Infinity` for every one
 * @param {Object<number, number>} [options.skippedEpochStarts={}] - By epoch, how many of its first slots are skipped
 * @param {Object<number, number>} [options.epochShifts={}] - By epoch, the seconds the times of its blocks are moved by
 * @param {number} [options.finalityLag=32] - How many slots back the validator holding three quarters of the stake names its root
 * @param {boolean} [options.stalled=false] - Whether it takes each request and answers none
 * @param {boolean} [options.stopsInBody=false] - Whether it answers each request with its headers and the start of a body, and sends no more
 * @returns {Promise<{url: string, chain: Object, close: function(): Promise<void>}>} The endpoint's url,
 *   the chain's settings, as `rewardSeconds` takes them, with `requests`, every request it has taken,
 *   `asks`, those requests by method, `blockTimeAsks`, the getBlockTime requests among them,
 *   `commitments`, the commitments they asked for, and a way to stop it
 */
export function startStandInX1({
  votePubkey,
  rewardLamports,
  nowSeconds,
  currentEpoch = 500,
  failEpochsThrough = -1,
  failEpochs = [],
  noRewardThrough = -1,
  noRewardEpochs = [],
  failBlockTimes = 0,
  skippedEpochStarts = {},
  epochShifts = {},
  finalityLag = 32,
  stalled = false,
  stopsInBody = false,
}) {
  const chain = {
    votePubkey,
    rewardLamports,
    nowSeconds,
    currentEpoch,
    failEpochsThrough,
    failEpochs,
    noRewardThrough,
    noRewardEpochs,
    failBlockTimes,
    skippedEpochStarts,
    epochShifts,
    finalityLag,
    blockTimeAsks: 0,
    commitments: new Set(),
    requests: 0,
    asks: {},
  };
  const server = http.createServer((request, response) => {
    if (stalled) return;
    if (stopsInBody) {
      response.writeHead(200, { "content-type": "application/json" });
      response.write('{"jsonrpc":"2.0",');
      return;
    }
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      const replyTo = (call) => ({
        jsonrpc: "2.0",
        id: call.id,
        ...answer(call.method, call.params ?? [], chain),
      });
      const calls = JSON.parse(body);
      for (const call of Array.isArray(calls) ? calls : [calls]) {
        chain.requests += 1;
        chain.asks[call.method] = (chain.asks[call.method] ?? 0) + 1;
        const named = (call.params ?? []).find(
          (param) =>
            param !== null &&
            typeof param === "object" &&
            "commitment" in param,
        );
        chain.commitments.add(named?.commitment ?? "finalized");
      }
      response.setHeader("content-type", "application/json");
      response.end(
        JSON.stringify(
          Array.isArray(calls) ? calls.map(replyTo) : replyTo(calls),
        ),
      );
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        chain,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
            server.closeAllConnections();
          }),
      });
    });
  });
}

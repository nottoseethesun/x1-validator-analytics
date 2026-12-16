/**
 * @fileoverview
 * What a reading asks of the X1 endpoint, by every step: the commitment
 * each request that takes one names, `finalized`, so it never counts a
 * block the chain can still drop; each failed request asked again; and a
 * block's time, asked only of blocks a final answer named.
 *
 * What: a block is final once validators holding more than two thirds of
 * the stake have finalized it (rewards/finality.js). A failed request for
 * a block, its time, the epoch schedule, the stakes or the newest final
 * slot is asked again twice, 2 seconds apart, so one passing error does
 * not end a long run.
 */

/** The commitment a reading asks for: blocks final on the chain. */
export const FINALIZED = "finalized";

/** How many more times a failed request is asked. */
const RETRIES = 2;

/** The wait before each new ask of a failed request, in milliseconds. */
const RETRY_WAIT_MS = 2000;

/**
 * Asks the chain, and asks again up to RETRIES times, RETRY_WAIT_MS apart,
 * after a failed request, so one passing error does not end a long run.
 *
 * @param {function(): Promise<*>} ask - The request
 * @param {string} what - What is asked, for the messages
 * @param {boolean} verbose - Whether to log each new ask
 * @returns {Promise<*>} The answer
 * @throws {Error} When every request fails, naming what was asked
 */
export async function askAgain(ask, what, verbose) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await ask();
    } catch (e) {
      if (attempt >= RETRIES) {
        throw new Error(`${what} failed ${attempt + 1} times: ${e.message}`, {
          cause: e,
        });
      }
      if (verbose) console.warn(`${what} failed: ${e.message}; asking again`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT_MS));
    }
  }
}

/**
 * The time of a block, in unix seconds, from the chain. web3.js gives a
 * block time as a BigInt of unix seconds, or null when it has none.
 *
 * @param {import('@solana/web3.js').Connection} connection - The X1 connection
 * @param {bigint|number} slot - The block's slot
 * @param {string} whose - Which block it is, for the messages, such as "the reward of epoch 499"
 * @param {boolean} verbose - Whether to log each step
 * @returns {Promise<number>} The block's time, in unix seconds
 * @throws {Error} When the chain gives no block time for it, or every request fails
 */
export async function blockSeconds(connection, slot, whose, verbose) {
  const blockTime = await askAgain(
    () => connection.getBlockTime(slot),
    `getBlockTime for slot ${slot}, ${whose},`,
    verbose,
  );
  if (blockTime === null) {
    throw new Error(`The chain gives no block time for slot ${slot}, ${whose}`);
  }
  if (verbose) console.log(`Block time of ${whose}: ${blockTime}`);
  return Number(blockTime);
}

/**
 * Exclusive cross-process file lock shared by goal records and settings files.
 *
 * Acquisition atomically creates `lockPath` holding `{ pid, startedAt }`. On
 * contention it retries a bounded number of times with a short synchronous
 * sleep, and removes stale locks (older than the TTL, or held by a dead pid).
 */

import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

export interface FileLock {
	release(): void;
}

interface FileLockOptions {
	attempts: number;
	retryMs: number;
	staleTtlMs: number;
	/** A lock held by a live process is recovered only past this hard ceiling (PID reuse after a crash). */
	maxLiveLockMs?: number;
	/** Error thrown once every attempt has failed. */
	timeoutError: () => Error;
}

let sleeper: Int32Array | undefined;

/** Synchronous bounded wait; Atomics.wait does not spin the CPU. */
export function sleepSync(ms: number): void {
	sleeper ??= new Int32Array(new SharedArrayBuffer(4));
	Atomics.wait(sleeper, 0, 0, ms);
}

/** True when a process with this pid exists (EPERM means it exists but is not ours). */
export function pidAlive(pid: number): boolean {
	if (!Number.isInteger(pid) || pid <= 0) return false;
	try {
		process.kill(pid, 0);
		return true;
	} catch (err) {
		return (err as NodeJS.ErrnoException).code === "EPERM";
	}
}

interface LockPayload {
	pid?: number;
	lockId?: string;
	raw?: string;
}

function readLockPayload(lockPath: string): LockPayload {
	let rawText: string;
	try {
		rawText = fs.readFileSync(lockPath, "utf8");
	} catch {
		return {};
	}
	try {
		const raw = JSON.parse(rawText) as Record<string, unknown>;
		return {
			pid: typeof raw.pid === "number" ? raw.pid : undefined,
			lockId: typeof raw.lockId === "string" ? raw.lockId : undefined,
			raw: rawText,
		};
	} catch {
		// Preserve malformed bytes to detect replacement before stale removal.
		return { raw: rawText };
	}
}

/** Acquire the lock or throw `timeoutError()`. Callers MUST release() in a finally block. */
export function acquireFileLock(lockPath: string, options: FileLockOptions): FileLock {
	const maxLiveLockMs = options.maxLiveLockMs ?? 10 * options.staleTtlMs;
	const lockId = randomUUID();
	const payload = JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), lockId });
	for (let attempt = 0; attempt < options.attempts; attempt++) {
		try {
			try {
				fs.writeFileSync(lockPath, payload, { flag: "wx" });
			} catch (err) {
				// The lock folder is made on first use, not checked on every call.
				if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
				fs.mkdirSync(path.dirname(lockPath), { recursive: true });
				fs.writeFileSync(lockPath, payload, { flag: "wx" });
			}
			let released = false;
			return {
				release(): void {
					if (released) return;
					released = true;
					try {
						// Stale recovery may have replaced our lock while this owner was
						// still running. Never unlink a replacement owner's lock.
						if (readLockPayload(lockPath).lockId === lockId) fs.unlinkSync(lockPath);
					} catch { /* already removed by stale recovery */ }
				},
			};
		} catch (err) {
			if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
		}
		let stale: boolean;
		let observed: { mtimeMs: number; payload: LockPayload };
		try {
			const stat = fs.statSync(lockPath);
			observed = { mtimeMs: stat.mtimeMs, payload: readLockPayload(lockPath) };
			const pid = observed.payload.pid;
			const ageMs = Date.now() - stat.mtimeMs;
			stale = pid !== undefined ? !pidAlive(pid) || ageMs > maxLiveLockMs : ageMs > options.staleTtlMs;
		} catch {
			// The holder released between EEXIST and stat: retry at once.
			continue;
		}
		if (stale) {
			try {
				// Re-check the exact observed metadata before unlinking so a waiter
				// cannot remove a replacement lock acquired meanwhile.
				const currentStat = fs.statSync(lockPath);
				const currentPayload = readLockPayload(lockPath);
				if (currentStat.mtimeMs === observed.mtimeMs && currentPayload.raw === observed.payload.raw) fs.unlinkSync(lockPath);
			} catch { /* another process recovered it first */ }
			continue;
		}
		sleepSync(options.retryMs);
	}
	throw options.timeoutError();
}

import { Injectable } from '@nestjs/common';
import { RefreshTokenStore } from '@neiore/core';

interface Entry {
  subject: string;
  familyId?: string;
  expiresAtSeconds: number;
}

/** For demonstrations and tests only: lost on restart, not shared between processes. */
@Injectable()
export class MemoryRefreshTokenStore implements RefreshTokenStore {
  private readonly live = new Map<string, Entry>();

  store(tokenId: string, subject: string, expiresAtSeconds: number, familyId?: string) {
    this.live.set(tokenId, { subject, familyId, expiresAtSeconds });
  }

  // No await between the check and the delete, so this is atomic inside one Node process.
  consume(tokenId: string, subject: string) {
    const entry = this.live.get(tokenId);
    if (!entry || entry.subject !== subject) return false;
    this.live.delete(tokenId);
    return entry.expiresAtSeconds > Math.floor(Date.now() / 1000);
  }

  revoke(tokenId: string, subject: string) {
    if (this.live.get(tokenId)?.subject === subject) this.live.delete(tokenId);
  }

  revokeFamily(familyId: string, subject: string) {
    for (const [id, entry] of this.live) {
      if (entry.familyId === familyId && entry.subject === subject) this.live.delete(id);
    }
  }
}

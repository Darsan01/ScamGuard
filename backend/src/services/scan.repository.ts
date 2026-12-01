import { ScanMetadata } from '../types/analysis';

export interface ScanRepository {
  save(scan: ScanMetadata): Promise<void>;
  findById(scanId: string): Promise<ScanMetadata | null>;
  list(): Promise<ScanMetadata[]>;
  deleteById(scanId: string): Promise<boolean>;
  deleteAll(): Promise<void>;
}

export class InMemoryScanRepository implements ScanRepository {
  private readonly scans = new Map<string, ScanMetadata>();
  private readonly maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  async save(scan: ScanMetadata): Promise<void> {
    this.scans.delete(scan.scanId);
    this.scans.set(scan.scanId, scan);
    while (this.scans.size > this.maxEntries) {
      const oldest = this.scans.keys().next().value;
      if (oldest === undefined) break;
      this.scans.delete(oldest);
    }
  }

  async findById(scanId: string): Promise<ScanMetadata | null> {
    return this.scans.get(scanId) ?? null;
  }

  async list(): Promise<ScanMetadata[]> {
    return [...this.scans.values()].reverse();
  }

  async deleteById(scanId: string): Promise<boolean> {
    return this.scans.delete(scanId);
  }

  async deleteAll(): Promise<void> {
    this.scans.clear();
  }
}

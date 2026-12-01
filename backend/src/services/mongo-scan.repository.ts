import { ScanAnalysisModel } from '../models/scan.model';
import { ScanMetadata } from '../types/analysis';
import { ScanRepository } from './scan.repository';

export class MongoScanRepository implements ScanRepository {
  async save(scan: ScanMetadata): Promise<void> {
    await ScanAnalysisModel.create(scan);
  }

  async findById(scanId: string): Promise<ScanMetadata | null> {
    return ScanAnalysisModel.findOne({ scanId }).lean<ScanMetadata>().exec();
  }

  async list(): Promise<ScanMetadata[]> {
    return ScanAnalysisModel.find().sort({ createdAt: -1 }).lean<ScanMetadata[]>().exec();
  }

  async deleteById(scanId: string): Promise<boolean> {
    const result = await ScanAnalysisModel.deleteOne({ scanId }).exec();
    return result.deletedCount > 0;
  }

  async deleteAll(): Promise<void> {
    await ScanAnalysisModel.deleteMany({}).exec();
  }
}

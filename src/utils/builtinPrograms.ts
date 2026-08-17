import { Service, IProgramDetail } from "../api/service";
import { IProgramIndexEntry } from "../models/program";

export interface IBuiltinPrograms {
  index: IProgramIndexEntry[];
  details: IProgramDetail[];
}

// Web keeps fetching programdata/, which webpack copies into the dist. Only the native build
// bundles the catalog (see builtinPrograms.native.ts), so the ~1MB blob stays out of the web bundle.
export async function BuiltinPrograms_load(service: Service): Promise<IBuiltinPrograms> {
  const index = await service.programsIndex();
  const details = await Promise.all(index.map((entry) => service.programDetail(entry.id)));
  return { index, details };
}

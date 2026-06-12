/**
 * @param {Array<{ declaration: { file: string }, callers: Array<{ file: string }>, dependents: Array<{ file: string }> }>} callGraph
 */
export function buildReverseIndex(callGraph) {
  const reverseCallers = {};
  const reverseDependents = {};

  for (const item of callGraph) {
    const declFile = item.declaration.file;
    for (const caller of item.callers) {
      if (!reverseCallers[caller.file]) {
        reverseCallers[caller.file] = new Set();
      }
      reverseCallers[caller.file].add(declFile);
    }
    for (const dep of item.dependents) {
      if (!reverseDependents[dep.file]) {
        reverseDependents[dep.file] = new Set();
      }
      reverseDependents[dep.file].add(declFile);
    }
  }

  const serialize = (obj) => {
    const result = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = Array.from(value).sort();
    }
    return result;
  };

  return {
    callers: serialize(reverseCallers),
    dependents: serialize(reverseDependents),
  };
}

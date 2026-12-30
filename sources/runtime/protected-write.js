// Preparations exist only during the synchronous, locked write. Both
// preferences and the independently saved corner use this same adapter.
const preparations = new Map();
function protectRecord(name) {
  return (prepare, write) => {
    preparations.set(name, prepare);
    try { return write(); } finally { preparations.delete(name); }
  };
}
function setProtectedRecord(name, value) {
  preparations.get(name)?.(value);
  return storageApis.setValue(name, value);
}

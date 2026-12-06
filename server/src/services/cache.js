// Tiny in-memory cache. Every database write bumps `version`, which instantly invalidates all cached answers.
// (Single Node process assumed. For several processes replace with Redis.)
let version = 0; const memo = new Map();
export const bump = () => { version++; memo.clear(); };
export const getVersion = () => version;
export async function cached(key, fn) {
  const k = `${version}:${key}`;
  if (memo.has(k)) return memo.get(k);
  const v = await fn(); if (version === Number(k.split(':')[0])) { memo.set(k, v); if (memo.size > 300) memo.delete(memo.keys().next().value); }
  return v;
}
export const cachePlugin = (schema) => {
  ['save', 'deleteOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'updateOne', 'updateMany', 'deleteMany', 'insertMany'].forEach((h) => schema.post(h, () => bump()));
};

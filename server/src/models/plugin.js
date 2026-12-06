// Makes every document JSON look like { id, ...fields } so the React app needs no changes.
export const jsonPlugin = (schema) => {
  schema.set('toJSON', { virtuals: false, versionKey: false, transform: (_, ret) => { ret.id = String(ret._id); delete ret._id; return ret; } });
};

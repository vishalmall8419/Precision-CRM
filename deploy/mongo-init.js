// Runs once on first start: creates an application user that can only touch the crms_business database.
db = db.getSiblingDB('crms_business');
db.createUser({ user: process.env.APP_DB_USER, pwd: process.env.APP_DB_PASSWORD, roles: [{ role: 'readWrite', db: 'crms_business' }] });

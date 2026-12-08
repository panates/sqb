import oracledb from 'oracledb';

/** The version of this package, the same as the `version` in its `package.json`. */
// Kept in step with package.json by `rman version` (see `.rmanrc` `version.stamp`).
// Never edit it by hand.
export const version = '6.8.2';

/**
 * Maps the `oracledb` driver's `DB_TYPE_*` names to SQB's Oracle data type names.
 *
 * @internal
 */
export const dataTypeNames = {
  [oracledb.DB_TYPE_BFILE.name]: 'BFILE',
  [oracledb.DB_TYPE_BINARY_DOUBLE.name]: 'BINARY_DOUBLE',
  [oracledb.DB_TYPE_BINARY_FLOAT.name]: 'BINARY_FLOAT',
  [oracledb.DB_TYPE_BINARY_INTEGER.name]: 'BINARY_INTEGER',
  [oracledb.DB_TYPE_BLOB.name]: 'BLOB',
  [oracledb.DB_TYPE_BOOLEAN.name]: 'BOOLEAN',
  [oracledb.DB_TYPE_CHAR.name]: 'CHAR',
  [oracledb.DB_TYPE_CLOB.name]: 'CLOB',
  [oracledb.DB_TYPE_CURSOR.name]: 'CURSOR',
  [oracledb.DB_TYPE_DATE.name]: 'DATE',
  [oracledb.DB_TYPE_INTERVAL_DS.name]: 'INTERVAL_DS',
  [oracledb.DB_TYPE_INTERVAL_YM.name]: 'INTERVAL_YM',
  [oracledb.DB_TYPE_LONG.name]: 'LONG',
  [oracledb.DB_TYPE_LONG_RAW.name]: 'LONG_RAW',
  [oracledb.DB_TYPE_NCHAR.name]: 'NCHAR',
  [oracledb.DB_TYPE_NCLOB.name]: 'NCLOB',
  [oracledb.DB_TYPE_NUMBER.name]: 'NUMBER',
  [oracledb.DB_TYPE_NVARCHAR.name]: 'NVARCHAR',
  [oracledb.DB_TYPE_OBJECT.name]: 'OBJECT',
  [oracledb.DB_TYPE_RAW.name]: 'RAW',
  [oracledb.DB_TYPE_ROWID.name]: 'ROWID',
  [oracledb.DB_TYPE_TIMESTAMP.name]: 'TIMESTAMP',
  [oracledb.DB_TYPE_TIMESTAMP_LTZ.name]: 'TIMESTAMP_LTZ',
  [oracledb.DB_TYPE_TIMESTAMP_TZ.name]: 'TIMESTAMP_TZ',
  [oracledb.DB_TYPE_VARCHAR.name]: 'VARCHAR',
};

/**
 * Maps the `oracledb` driver's `DB_TYPE_*` names to the JS type name reported
 * for a fetched column of that type.
 *
 * @internal
 */
// Keyed by DB_TYPE name, but `OraConnection.execute` looks it up by the
// numeric fetch type, so `jsType` is always undefined today (known bug).
export const fetchTypeMap = {
  [oracledb.DB_TYPE_BFILE.name]: 'object',
  [oracledb.DB_TYPE_BINARY_DOUBLE.name]: 'number',
  [oracledb.DB_TYPE_BINARY_FLOAT.name]: 'number',
  [oracledb.DB_TYPE_BINARY_INTEGER.name]: 'number',
  [oracledb.DB_TYPE_BLOB.name]: 'object',
  [oracledb.DB_TYPE_BOOLEAN.name]: 'boolean',
  [oracledb.DB_TYPE_CHAR.name]: 'string',
  [oracledb.DB_TYPE_CLOB.name]: 'object',
  [oracledb.DB_TYPE_CURSOR.name]: 'object',
  [oracledb.DB_TYPE_DATE.name]: 'Date',
  [oracledb.DB_TYPE_INTERVAL_DS.name]: 'string',
  [oracledb.DB_TYPE_INTERVAL_YM.name]: 'string',
  [oracledb.DB_TYPE_LONG.name]: 'number',
  [oracledb.DB_TYPE_LONG_RAW.name]: 'Buffer',
  [oracledb.DB_TYPE_NCHAR.name]: 'string',
  [oracledb.DB_TYPE_NCLOB.name]: 'object',
  [oracledb.DB_TYPE_NUMBER.name]: 'number',
  [oracledb.DB_TYPE_NVARCHAR.name]: 'string',
  [oracledb.DB_TYPE_OBJECT.name]: 'object',
  [oracledb.DB_TYPE_RAW.name]: 'Buffer',
  [oracledb.DB_TYPE_ROWID.name]: 'number',
  [oracledb.DB_TYPE_TIMESTAMP.name]: 'Date',
  [oracledb.DB_TYPE_TIMESTAMP_LTZ.name]: 'Date',
  [oracledb.DB_TYPE_TIMESTAMP_TZ.name]: 'Date',
  [oracledb.DB_TYPE_VARCHAR.name]: 'string',
};

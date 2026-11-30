// Every field of a CSV / Excel export, in file order. The NPI Explorer table
// shows the same columns. `key` is the header written to the file and the value
// accepted in the `columns` of POST /api/exports.
export const EXPORT_COLUMNS = [
  { key: "NPI", label: "NPI" },
  { key: "FirstName", label: "First Name" },
  { key: "LastName", label: "Last Name" },
  { key: "Credential", label: "Credential" },
  { key: "OrganizationName", label: "Organization Name" },
  { key: "EntityType", label: "Entity Type" },
  { key: "PrimaryTaxonomyCode", label: "Taxonomy Code" },
  { key: "PrimaryTaxonomyDescription", label: "Taxonomy Description" },
  { key: "PracticeAddress", label: "Practice Address" },
  { key: "PracticeCity", label: "Practice City" },
  { key: "PracticeState", label: "Practice State" },
  { key: "PracticeZip", label: "Practice ZIP" },
  { key: "PracticePhoneRaw", label: "Practice Phone" },
  { key: "PracticePhoneE164", label: "Practice Phone (E.164)" },
  { key: "MailingPhoneRaw", label: "Mailing Phone" },
  { key: "Status", label: "Status" },
  { key: "ConsentStatus", label: "Consent Status" },
] as const

export type ExportColumnKey = (typeof EXPORT_COLUMNS)[number]["key"]

export const EXPORT_COLUMN_KEYS = EXPORT_COLUMNS.map((c) => c.key)

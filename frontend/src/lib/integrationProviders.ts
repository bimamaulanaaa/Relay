// Integration provider catalog for AI Agent tools.
//
// Each provider exposes one or more "actions". An action is a thin template
// over an HTTP request: URL, method, headers, optional body_template, plus
// the JSON-schema parameters the LLM must extract.
//
// Two layers of templating are used:
//   • {{cred.NAME}}   — substituted at save time from credentialFields below.
//   • {{NAME}}        — left intact for the backend to fill at runtime from
//                       the LLM-generated arguments (executeHTTPTool).

export type ParamType = 'string' | 'number' | 'boolean';

export interface ProviderParameter {
    name: string;
    type: ParamType;
    description: string;
    required?: boolean;
}

export interface CredentialField {
    key: string;
    label: string;
    placeholder?: string;
    secret?: boolean;
    helper?: string;
}

export interface ProviderAction {
    id: string;
    name: string;
    description: string;
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    url: string;
    headers?: Record<string, string>;
    body_template?: string;
    body_transform?: string;
    parameters: ProviderParameter[];
    // Auth wiring:
    //   bearer_from: credential key to send as "Authorization: Bearer <value>"
    //   header_auth: { header: "...", value: "..." } (value may use {{cred.X}})
    bearer_from?: string;
    header_auth?: { header: string; value: string };
    defaultToolName?: string;
    // Per-action link to the official endpoint documentation.
    docsUrl?: string;
}

export interface ProviderDef {
    id: string;
    name: string;
    color: string; // tailwind text color class, e.g. "text-red-600"
    bgColor: string; // tailwind bg class, e.g. "bg-red-50"
    description: string;
    docsUrl?: string;
    credentialFields: CredentialField[];
    actions: ProviderAction[];
}

// -------------------- helpers used by callers --------------------

/** Replace {{cred.X}} inside a string using user-supplied credential values. */
export function applyCredTemplate(str: string, creds: Record<string, string>): string {
    return str.replace(/\{\{\s*cred\.([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => creds[key] ?? '');
}

export function buildToolParameters(parameters: ProviderParameter[]) {
    const properties: Record<string, { type: string; description: string }> = {};
    const required: string[] = [];
    parameters.forEach((p) => {
        properties[p.name] = { type: p.type, description: p.description };
        if (p.required) required.push(p.name);
    });
    return { type: 'object', properties, required };
}

// -------------------- providers --------------------

export const PROVIDERS: ProviderDef[] = [
    {
        id: 'GMAIL',
        name: 'Gmail',
        color: 'text-red-600',
        bgColor: 'bg-red-50',
        description: 'Send and read email through your Gmail account.',
        docsUrl: 'https://developers.google.com/gmail/api/reference/rest',
        credentialFields: [
            {
                key: 'access_token',
                label: 'OAuth Access Token',
                placeholder: 'ya29.a0...',
                secret: true,
                helper: 'Generate via Google OAuth Playground with the gmail.modify scope.',
            },
        ],
        actions: [
            {
                id: 'send_email',
                name: 'Send Email',
                description: 'Send an email from the connected Gmail account.',
                method: 'POST',
                url: 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
                bearer_from: 'access_token',
                body_transform: 'gmail_send',
                defaultToolName: 'gmail_send_email',
                docsUrl: 'https://developers.google.com/gmail/api/reference/rest/v1/users.messages/send',
                parameters: [
                    { name: 'to', type: 'string', description: 'Recipient email address.', required: true },
                    { name: 'subject', type: 'string', description: 'Subject line.', required: true },
                    { name: 'body', type: 'string', description: 'Plain text email body.', required: true },
                ],
            },
            {
                id: 'search_messages',
                name: 'Search Messages',
                description: 'Search the inbox for messages matching a query (Gmail search syntax).',
                method: 'GET',
                url: 'https://gmail.googleapis.com/gmail/v1/users/me/messages',
                bearer_from: 'access_token',
                defaultToolName: 'gmail_search_messages',
                docsUrl: 'https://developers.google.com/gmail/api/reference/rest/v1/users.messages/list',
                parameters: [
                    { name: 'q', type: 'string', description: 'Gmail search query, e.g. "from:alice is:unread".', required: true },
                    { name: 'maxResults', type: 'number', description: 'Maximum messages to return (default 10).' },
                ],
            },
            {
                id: 'get_message',
                name: 'Get Message',
                description: 'Retrieve the full contents of a specific message by ID.',
                method: 'GET',
                url: 'https://gmail.googleapis.com/gmail/v1/users/me/messages/{{id}}?format=full',
                bearer_from: 'access_token',
                defaultToolName: 'gmail_get_message',
                docsUrl: 'https://developers.google.com/gmail/api/reference/rest/v1/users.messages/get',
                parameters: [
                    { name: 'id', type: 'string', description: 'Gmail message ID.', required: true },
                ],
            },
        ],
    },

    {
        id: 'GOOGLE_SHEETS',
        name: 'Google Sheets',
        color: 'text-emerald-600',
        bgColor: 'bg-emerald-50',
        description: 'Read, append, and update rows in spreadsheets.',
        docsUrl: 'https://developers.google.com/sheets/api/reference/rest',
        credentialFields: [
            {
                key: 'access_token',
                label: 'OAuth Access Token',
                placeholder: 'ya29.a0...',
                secret: true,
                helper: 'Use the spreadsheets scope from Google OAuth Playground.',
            },
        ],
        actions: [
            {
                id: 'read_range',
                name: 'Read Range',
                description: 'Read values from a sheet range, e.g. "Sheet1!A1:D10".',
                method: 'GET',
                url: 'https://sheets.googleapis.com/v4/spreadsheets/{{spreadsheetId}}/values/{{range}}',
                bearer_from: 'access_token',
                defaultToolName: 'sheets_read_range',
                docsUrl: 'https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/get',
                parameters: [
                    { name: 'spreadsheetId', type: 'string', description: 'Spreadsheet ID from the URL.', required: true },
                    { name: 'range', type: 'string', description: 'A1 notation range, e.g. "Sheet1!A1:D10".', required: true },
                ],
            },
            {
                id: 'append_row',
                name: 'Append Row',
                description: 'Append a row of comma-separated values to a sheet.',
                method: 'POST',
                url: 'https://sheets.googleapis.com/v4/spreadsheets/{{spreadsheetId}}/values/{{range}}:append?valueInputOption=USER_ENTERED',
                bearer_from: 'access_token',
                body_template: '{"values":[[{{values}}]]}',
                defaultToolName: 'sheets_append_row',
                docsUrl: 'https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/append',
                parameters: [
                    { name: 'spreadsheetId', type: 'string', description: 'Spreadsheet ID from the URL.', required: true },
                    { name: 'range', type: 'string', description: 'Sheet/range to append into, e.g. "Sheet1!A1".', required: true },
                    { name: 'values', type: 'string', description: 'Comma-separated cell values, each quoted, e.g. "Alice","alice@example.com",42.', required: true },
                ],
            },
        ],
    },

    {
        id: 'GOOGLE_DOCS',
        name: 'Google Docs',
        color: 'text-blue-600',
        bgColor: 'bg-blue-50',
        description: 'Read documents, create new ones, insert text.',
        docsUrl: 'https://developers.google.com/docs/api/reference/rest',
        credentialFields: [
            {
                key: 'access_token',
                label: 'OAuth Access Token',
                placeholder: 'ya29.a0...',
                secret: true,
                helper: 'Use the documents scope from Google OAuth Playground.',
            },
        ],
        actions: [
            {
                id: 'get_document',
                name: 'Get Document',
                description: 'Fetch the contents of a Google Doc by ID.',
                method: 'GET',
                url: 'https://docs.googleapis.com/v1/documents/{{documentId}}',
                bearer_from: 'access_token',
                defaultToolName: 'docs_get_document',
                docsUrl: 'https://developers.google.com/docs/api/reference/rest/v1/documents/get',
                parameters: [
                    { name: 'documentId', type: 'string', description: 'Google Doc ID from the URL.', required: true },
                ],
            },
            {
                id: 'create_document',
                name: 'Create Document',
                description: 'Create a new empty Google Doc with the given title.',
                method: 'POST',
                url: 'https://docs.googleapis.com/v1/documents',
                bearer_from: 'access_token',
                body_template: '{"title":"{{title}}"}',
                defaultToolName: 'docs_create_document',
                docsUrl: 'https://developers.google.com/docs/api/reference/rest/v1/documents/create',
                parameters: [
                    { name: 'title', type: 'string', description: 'Document title.', required: true },
                ],
            },
            {
                id: 'append_text',
                name: 'Append Text',
                description: 'Append text to the end of an existing Google Doc.',
                method: 'POST',
                url: 'https://docs.googleapis.com/v1/documents/{{documentId}}:batchUpdate',
                bearer_from: 'access_token',
                body_template: '{"requests":[{"insertText":{"endOfSegmentLocation":{},"text":"{{text}}"}}]}',
                defaultToolName: 'docs_append_text',
                docsUrl: 'https://developers.google.com/docs/api/reference/rest/v1/documents/batchUpdate',
                parameters: [
                    { name: 'documentId', type: 'string', description: 'Google Doc ID.', required: true },
                    { name: 'text', type: 'string', description: 'Text to append. Embed \\n for newlines.', required: true },
                ],
            },
        ],
    },

];

export const PROVIDER_BY_ID: Record<string, ProviderDef> = Object.fromEntries(
    PROVIDERS.map((p) => [p.id, p]),
);

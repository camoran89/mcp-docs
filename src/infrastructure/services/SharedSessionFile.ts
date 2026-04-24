import * as os from 'os';
import * as path from 'path';

export const SHARED_SESSION_FILE = path.join(os.tmpdir(), 'mcp_satrack_session.json');

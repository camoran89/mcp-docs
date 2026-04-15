/** Azure AD session signing secret — injected from K8s deployment secrets. */
export const SESSION_SECRET: string = process.env.AZURE_SESSION_SECRET || '';

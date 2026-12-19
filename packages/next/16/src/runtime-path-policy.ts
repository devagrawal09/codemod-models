/** Protected paths, relative to the workspace and using slash separators. */
export const FORBIDDEN_RUNTIME_PATH = /(?:^|\/)(?:\.git|\.env[^/]*|\.npmrc|\.netrc|\.pypirc|\.ssh|\.aws|\.htpasswd|\.dockercfg|\.docker\/config\.json|id_[^/]*|[^/]*\.(?:pem|key|p12|pfx)|(?:credentials|service-account)[^/]*\.(?:json|ya?ml|graphql))(?:\/|$)/i;

/**
 * Reads settings from SSM Parameter Store.
 *
 * Layout: one parameter per setting under a prefix, named like the env var, e.g.
 *   /ebay-listings/sandbox/EBAY_CLIENT_ID          String
 *   /ebay-listings/sandbox/EBAY_CLIENT_SECRET      SecureString
 *   /ebay-listings/sandbox/EBAY_REFRESH_TOKEN      SecureString
 */
import { GetParametersByPathCommand, PutParameterCommand, SSMClient } from "@aws-sdk/client-ssm";

export const defaultPrefix = (env: string) => `/ebay-listings/${env}/`;

export async function loadSsmParameters(
  prefix: string,
  ssm: Pick<SSMClient, "send"> = new SSMClient({}),
): Promise<Record<string, string>> {
  const path = prefix.endsWith("/") ? prefix : `${prefix}/`;
  const out: Record<string, string> = {};
  let NextToken: string | undefined;
  do {
    const page = await ssm.send(
      new GetParametersByPathCommand({ Path: path, WithDecryption: true, Recursive: false, NextToken }),
    );
    for (const p of page.Parameters ?? []) {
      if (p.Name && p.Value !== undefined) out[p.Name.slice(path.length)] = p.Value;
    }
    NextToken = page.NextToken;
  } while (NextToken);
  return out;
}

/** Writes settings to SSM. Secret keys become SecureString, the rest String. */
export async function putSsmParameters(
  prefix: string,
  values: Record<string, string>,
  secretKeys: readonly string[],
  ssm: Pick<SSMClient, "send"> = new SSMClient({}),
): Promise<string[]> {
  const path = prefix.endsWith("/") ? prefix : `${prefix}/`;
  const written: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    if (!value) continue;
    await ssm.send(
      new PutParameterCommand({
        Name: path + key,
        Value: value,
        Type: secretKeys.includes(key) ? "SecureString" : "String",
        Overwrite: true,
      }),
    );
    written.push(path + key);
  }
  return written;
}

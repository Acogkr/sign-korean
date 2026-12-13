const fs = require("node:fs");
const path = require("node:path");
function validateRelease(env, manifest) {
  const failures = [];
  if (env.SIGN_RELEASE !== "1") failures.push("SIGN_RELEASE must be 1");
  for (const key of ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_BUSINESS_WEB_URL"]) {
    try { const url = new URL(env[key]); if (url.protocol !== "https:" || /(^localhost$|\.invalid$|^127\.)/.test(url.hostname)) throw Error(); }
    catch { failures.push(key + " must be a production HTTPS URL"); }
  }
  if (env.EXPO_PUBLIC_LOCAL_PREVIEW === "1") failures.push("Local preview must be disabled");
  if (env.EXPO_PUBLIC_QA_ENABLED === "1") failures.push("QA login must be disabled");
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "")) failures.push("Google web client ID is required");
  if (!manifest.sources.length || manifest.sources.some(s => s.commercialUseApproved !== true)) failures.push("Photo commercial-use permissions are required");
  return failures;
}
module.exports = { validateRelease };
if (require.main === module) {
  const manifest = { sources: ["nationwide"].flatMap(name => JSON.parse(fs.readFileSync(path.join(__dirname, "../content/" + name + "/manifest.json"), "utf8")).sources) };
  const failures = [...validateRelease(process.env, manifest), ...require("./check-public-content.cjs").checkPublicContent()];
  if (failures.length) { console.error("Release blocked:\n" + failures.map(s => "- " + s).join("\n")); process.exit(1); }
}

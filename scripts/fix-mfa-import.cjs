const fs = require("fs");
const authMfa = fs.readFileSync("lib/auth-mfa.ts", "utf8");
const qrName = authMfa.match(/export async function (getM[A-Za-z]*)/)[1];
const otherNames = ["generateBackupCodes", "hashBackupCode", "verifyMFAToken", "verifyBackupCode"];

let route = fs.readFileSync("app/api/auth/mfa/route.ts", "utf8");
const importRe = /import \{[^}]*\} from "@\/lib\/auth-mfa";/;
const replacement = `import {\n  generateMFASecret,\n  ${qrName},\n  ${otherNames.join(",\n  ")}\n} from "@/lib/auth-mfa";`;
route = route.replace(importRe, replacement);
fs.writeFileSync("app/api/auth/mfa/route.ts", route);
console.log("QR name:", qrName);
console.log("Import replaced.");

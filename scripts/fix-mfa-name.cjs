const fs = require("fs");
const src = fs.readFileSync("lib/auth-mfa.ts", "utf8");
const m = src.match(/export async function (getM[A-Za-z]*)/);
const real = m[1];
console.log("REAL:", JSON.stringify(real));
let route = fs.readFileSync("app/api/auth/mfa/route.ts", "utf8");
route = route.replace(/getM Brachio[A-Za-z]*/g, real);
fs.writeFileSync("app/api/auth/mfa/route.ts", route);
console.log("REPLACED");

import { createDurableVault } from "./durable-vault";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import { gcm } from "@noble/ciphers/aes.js";
import {
  bytesToHex,
  hexToBytes,
  utf8ToBytes,
  bytesToUtf8,
} from "@noble/ciphers/utils.js";
const options = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

let keyPromise: Promise<Uint8Array> | undefined;
async function key() {
  if (!keyPromise) keyPromise = (async () => {
    let k = await SecureStore.getItemAsync("sk.vault.key", options);
    if (!k) {
      k = bytesToHex(Crypto.getRandomBytes(32));
      await SecureStore.setItemAsync("sk.vault.key", k, options);
    }
    return hexToBytes(k);
  })().catch(error => { keyPromise = undefined; throw error; });
  return keyPromise;
}
const vault = createDurableVault({
 read: async name => { const f = new File(Paths.document, "sk-" + name + ".vault"); return f.exists ? f.text() : null; },
 write: async (name, data) => { new File(Paths.document, "sk-" + name + ".vault").write(data); },
 remove: async name => { const f = new File(Paths.document, "sk-" + name + ".vault"); if (f.exists) f.delete(); },
 encode: async value => {
  const nonce = Crypto.getRandomBytes(12);
  return JSON.stringify({ nonce: bytesToHex(nonce), data: bytesToHex(gcm(await key(), nonce).encrypt(utf8ToBytes(JSON.stringify(value)))) });
 },
 decode: async raw => {
  const e = JSON.parse(raw);
  return JSON.parse(bytesToUtf8(gcm(await key(), hexToBytes(e.nonce)).decrypt(hexToBytes(e.data))));
 },
});
export const readLocal = vault.read;
export const writeLocal = vault.write;
export const eraseLocal = vault.erase;
export const tokenStorage = {
  get: () => SecureStore.getItemAsync("sk.refresh", options),
  set: (v: string) => SecureStore.setItemAsync("sk.refresh", v, options),
  clear: () => SecureStore.deleteItemAsync("sk.refresh", options),
};

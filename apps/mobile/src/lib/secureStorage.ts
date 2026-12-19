// Supabase sessions exceed SecureStore's ~2 KB value limit. Pattern: encrypt the session with a random
// AES key kept in SecureStore (Keychain/Keystore); keep only the ciphertext in AsyncStorage.
import "react-native-get-random-values";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import * as aesjs from "aes-js";

export class LargeSecureStore {
  private async encrypt(key: string, value: string): Promise<string> {
    const encKey = crypto.getRandomValues(new Uint8Array(32));
    const cipher = new aesjs.ModeOfOperation.ctr(encKey, new aesjs.Counter(1));
    const encrypted = cipher.encrypt(aesjs.utils.utf8.toBytes(value));
    await SecureStore.setItemAsync(key, aesjs.utils.hex.fromBytes(encKey));
    return aesjs.utils.hex.fromBytes(encrypted);
  }
  private async decrypt(key: string, value: string): Promise<string | null> {
    const encKeyHex = await SecureStore.getItemAsync(key);
    if (!encKeyHex) return null;
    const cipher = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(encKeyHex), new aesjs.Counter(1));
    return aesjs.utils.utf8.fromBytes(cipher.decrypt(aesjs.utils.hex.toBytes(value)));
  }
  async getItem(key: string): Promise<string | null> {
    const enc = await AsyncStorage.getItem(key);
    return enc ? this.decrypt(key, enc) : null;
  }
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
    await SecureStore.deleteItemAsync(key);
  }
  async setItem(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(key, await this.encrypt(key, value));
  }
}

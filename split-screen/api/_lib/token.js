import { customAlphabet } from "nanoid";

// 12+ char unguessable token per spec, URL-safe alphabet.
const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const generateToken = customAlphabet(alphabet, 16);

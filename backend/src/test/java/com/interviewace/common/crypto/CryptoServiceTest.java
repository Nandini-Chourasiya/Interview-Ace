package com.interviewace.common.crypto;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class CryptoServiceTest {

    private final CryptoService crypto =
        new CryptoService("unit-test-secret-key-abcdefghijklmnop", "unit-test-dedicated-key");

    @Test
    void encryptThenDecrypt_roundTrips() {
        String plain = "123456789012";
        String enc = crypto.encrypt(plain);
        assertNotNull(enc);
        assertNotEquals(plain, enc, "ciphertext must not equal plaintext");
        assertEquals(plain, crypto.decrypt(enc));
    }

    @Test
    void encrypt_usesFreshIv_soCiphertextDiffersEachTime() {
        String a = crypto.encrypt("same-value");
        String b = crypto.encrypt("same-value");
        assertNotEquals(a, b, "a random IV must make each ciphertext unique");
        assertEquals("same-value", crypto.decrypt(a));
        assertEquals("same-value", crypto.decrypt(b));
    }

    @Test
    void nullAndBlank_passThroughAsNull() {
        assertNull(crypto.encrypt(null));
        assertNull(crypto.encrypt(""));
        assertNull(crypto.decrypt(null));
    }
}

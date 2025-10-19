import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import base64url from 'base64url';
import { cryptosuite as eddsaRdfc2022CryptoSuite } from '@digitalbazaar/eddsa-rdfc-2022-cryptosuite';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import fetch, { FormData } from 'node-fetch';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3002;
const VALIDATOR_URL = process.env.VALIDATOR || 'http://localhost:8081'

// Middleware
app.use(express.json());
app.use(express.static(__dirname));

// Helper function to validate signed badge with Java validator
async function validateWithJavaValidator(signedBadge) {
  try {
    console.log('🔍 Validating signed badge with Java validator...');

    const validatorUrl = `${VALIDATOR_URL}/api/validate?validatorId=OB30Inspector`;
    const formData = new FormData();
    console.log('Validator URL used:', validatorUrl || 'UNKNOWN');
    // Create a temporary JSON file from the signed badge
    const badgeJson = JSON.stringify(signedBadge, null, 2);
    const blob = new Blob([badgeJson], { type: 'application/json' });
    formData.append('file', blob, 'signed-badge.json');

    const response = await fetch(validatorUrl, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`Validator returned ${response.status}: ${response.statusText}`);
    }

    const validationResult = await response.json();
    console.log('✅ Validation complete:', validationResult.summary?.outcome || 'UNKNOWN');

    // Check if it's a signature verification issue vs other issues
    if (validationResult.summary?.outcome === 'ERROR' && validationResult.errors?.length > 0) {
      const error = validationResult.errors[0];
      if (error.message.includes('Embedded proof verification failed')) {
        console.log('🔑 DID:key resolution and key extraction successful - signature verification failed');
        console.log('   This indicates canonicalization mismatch between signer and validator');
      }
    }

    return {
      valid: validationResult.summary?.outcome === 'VALID',
      errors: validationResult.errors || [],
      warnings: validationResult.warnings || [],
      result: validationResult
    };
  } catch (error) {
    console.error('❌ Validation error:', error.message);
    return {
      valid: false,
      error: `Validation failed: ${error.message}`,
      warnings: [],
      result: null
    };
  }
}

// API endpoint for signing badges
app.post('/api/sign', async (req, res) => {
  try {
    const { badge, privateKey, controller, publicKeyMultibase } = req.body;

    if (!badge || !privateKey || !controller) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: badge, privateKey, controller'
      });
    }

    console.log('Signing request received for badge:', badge.id);
    console.log('Using strict RDFC-2022 canonicalization + TweetNaCl signing to match Java validator');

    // Convert private key from base64url to bytes
    if (!privateKey || privateKey === 'undefined' || privateKey === 'null') {
      throw new Error('Private key is missing, undefined, or null');
    }
    const privBytes = base64url.toBuffer(privateKey);

    // Extract the 32-byte seed from the 64-byte private key
    const seed = privBytes.slice(0, 32);

    // Create the key pair with TweetNaCl
    const keyPair = nacl.sign.keyPair.fromSeed(seed);
    console.log('TweetNaCl key pair generated');

    // Create a copy of the badge without any proof for canonicalization
    const unsignedBadge = { ...badge };
    delete unsignedBadge.proof;

    // Use RDFC-2022 canonicalization with safe mode disabled to handle custom extensions
    console.log('🔧 Using RDFC-2022 canonicalization to match Java validator...');

    // Create canonicalization options with safe mode disabled for custom JSON-LD extensions
    const canonicalData = await eddsaRdfc2022CryptoSuite.canonize(unsignedBadge, {
      safe: false,  // Disable safe mode to allow custom extensions like "EducredentialAchievement"
      eventHandler: null // Suppress warnings about relative type references
    });
    console.log('✅ Document canonicalized with RDFC-2022, length:', canonicalData.length);

    // Create verification method using DID:key (direct support in Java validator)
    // Add Ed25519 multicodec prefix (0xed01) to public key before encoding
    const ed25519Prefix = new Uint8Array([0xed, 0x01]);
    const publicKeyWithPrefix = new Uint8Array(ed25519Prefix.length + keyPair.publicKey.length);
    publicKeyWithPrefix.set(ed25519Prefix);
    publicKeyWithPrefix.set(keyPair.publicKey, ed25519Prefix.length);

    const didKeyMultibase = 'z' + bs58.encode(publicKeyWithPrefix);
    const didKeyVerificationMethod = `did:key:${didKeyMultibase}`;

    console.log('Using DID:key verification method:', didKeyVerificationMethod);

    // Create the proof configuration with proper DataIntegrityProof structure
    const proof = {
      type: 'DataIntegrityProof',
      cryptosuite: 'eddsa-rdfc-2022',
      created: new Date().toISOString(),
      verificationMethod: didKeyVerificationMethod,
      proofPurpose: 'assertionMethod'
    };

    // Use RDFC-2022 canonicalization for proof options to match Java validator
    const proofOptions = { ...proof };
    delete proofOptions.proofValue;

    // Add @context to proof options for proper JSON-LD canonicalization
    const proofWithContext = {
      '@context': badge['@context'], // Use same context as the document
      ...proofOptions
    };

    const canonicalProofOptions = await eddsaRdfc2022CryptoSuite.canonize(proofWithContext, {
      safe: false,  // Disable safe mode to handle custom contexts
      eventHandler: null // Suppress warnings
    });
    console.log('✅ Proof options canonicalized with RDFC-2022, length:', canonicalProofOptions.length);

    // Follow W3C eddsa-rdfc-2022 specification:
    // 1. Hash the canonicalized document (SHA-256)
    // 2. Hash the proof configuration (SHA-256)
    // 3. Concatenate: proofConfigHash + transformedDocumentHash
    // 4. Sign the concatenated hashes

    console.log('🔧 Following W3C eddsa-rdfc-2022 specification for hashing and concatenation...');

    const transformedDocumentHash = crypto.createHash('sha256').update(canonicalData, 'utf8').digest();
    const proofConfigHash = crypto.createHash('sha256').update(canonicalProofOptions, 'utf8').digest();

    console.log('📊 Document hash length:', transformedDocumentHash.length, 'bytes');
    console.log('📊 Proof config hash length:', proofConfigHash.length, 'bytes');

    // Concatenate in correct order: proofConfigHash + transformedDocumentHash
    const hashData = Buffer.concat([proofConfigHash, transformedDocumentHash]);
    console.log('📊 Combined hash data length:', hashData.length, 'bytes');

    // Sign the combined hashes with TweetNaCl
    const signature = nacl.sign.detached(hashData, keyPair.secretKey);

    // Encode the signature in base58btc with z prefix
    proof.proofValue = 'z' + bs58.encode(signature);

    // Create the signed credential with proper proof array structure
    const signedBadge = {
      ...badge,
      proof: [proof]
    };

    console.log('✅ Badge signed successfully with strict RDFC-2022 + TweetNaCl approach');

    // Validate the signed badge with the Java validator
    const validationResult = await validateWithJavaValidator(signedBadge);

    res.json({
      success: true,
      signedBadge: signedBadge,
      validation: validationResult
    });

  } catch (error) {
    console.error('Signing error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// API endpoint for generating new key pairs
app.post('/api/generate-key', async (req, res) => {
  try {
    console.log('Generating new Ed25519 key pair...');

    // Generate key pair directly with tweetnacl
    const keyPair = nacl.sign.keyPair();

    // Create compatible key format
    const privateKeyBase64url = base64url(keyPair.secretKey);
    const publicKeyBase58 = bs58.encode(keyPair.publicKey);

    // Create multibase encoded public key (z prefix for base58btc)
    const publicKeyMultibase = `z${publicKeyBase58}`;

    // Generate controller DID from public key
    const controller = `did:key:${publicKeyMultibase}`;

    // Also create fragment-based verification method for the proof
    const fragmentVerificationMethod = `${req.body.issuerUrl || 'https://example.com/issuer'}#${publicKeyMultibase}`;

    console.log('Key pair generated successfully with controller:', controller);

    res.json({
      success: true,
      privateKey: privateKeyBase64url,
      publicKeyMultibase,
      controller
    });

  } catch (error) {
    console.error('Key generation error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Serve the main HTML file
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Handle other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Open Badge Signer running at http://localhost:${PORT}`);
  console.log(`📝 Open your browser and navigate to the URL above to start signing badges!`);
  console.log(`🔧 Using strict RDFC-2022 canonicalization + TweetNaCl signing`);
  console.log(`⏰ Server started at: ${new Date().toISOString()}`);
});
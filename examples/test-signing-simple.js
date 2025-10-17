import fs from 'fs';

async function testSigning() {
  try {
    console.log('🚀 Testing complete signing and validation workflow...\n');

    // Step 1: Generate keys
    console.log('1️⃣ Generating new key pair...');
    const keyResponse = await fetch('http://localhost:3002/api/generate-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });

    const keyData = await keyResponse.json();
    console.log('✅ Generated keys:');
    console.log('   Controller:', keyData.controller);

    // Step 2: Load the unsigned badge
    console.log('\n2️⃣ Loading unsigned badge...');
    const badgeJson = JSON.parse(fs.readFileSync('examples/test-badge-unsigned.json', 'utf8'));
    console.log('✅ Loaded badge:', badgeJson.id);

    // Step 3: Sign the badge
    console.log('\n3️⃣ Signing badge and validating...');
    const signResponse = await fetch('http://localhost:3002/api/sign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        badge: badgeJson,
        privateKey: keyData.privateKey,
        controller: keyData.controller
      })
    });

    const signResult = await signResponse.json();

    if (signResult.success) {
      console.log('✅ Badge signed successfully!');
      console.log('   Proof type:', signResult.signedBadge.proof[0].type);
      console.log('   Cryptosuite:', signResult.signedBadge.proof[0].cryptosuite);

      // Step 4: Show validation results
      console.log('\n4️⃣ Java Validator Results:');
      if (signResult.validation) {
        if (signResult.validation.valid) {
          console.log('🎯 VALIDATION: ✅ PASSED');
          console.log('   The signed badge was successfully validated!');
        } else {
          console.log('🎯 VALIDATION: ❌ FAILED');
          console.log('   Error:', signResult.validation.error);
        }
      } else {
        console.log('🎯 VALIDATION: ⚠️ Could not connect to Java validator');
      }

      // Step 5: Save the signed badge
      const filename = 'examples/test-result-signed.json';
      fs.writeFileSync(filename, JSON.stringify(signResult.signedBadge, null, 2));
      console.log('\n📄 Signed badge saved as:', filename);

    } else {
      console.error('❌ Signing failed:', signResult.error);
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

testSigning();
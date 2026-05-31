import fetch from 'node-fetch';

async function testApi() {
  try {
    console.log("Testing API endpoint...");
    
    const response = await fetch("http://localhost:3000/api/admin/products?type=IN_PERSON_SESSION");
    console.log(`Status: ${response.status}`);
    
    if (response.ok) {
      const data = await response.json();
      console.log(`Found ${data.products.length} IN_PERSON_SESSION products`);
      if (data.products.length > 0) {
        console.log("First product:");
        console.log(JSON.stringify(data.products[0], null, 2));
      }
    } else {
      const errorText = await response.text();
      console.log(`Error: ${errorText}`);
    }
  } catch (error) {
    console.error("Error calling API:", error);
  }
}

testApi();
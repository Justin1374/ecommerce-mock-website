
const API_BASE = "http://127.0.0.1:5000/api";
const results = document.getElementById("results");
const searchContainer = document.getElementById("searchContainer");

//Inital catalog load
async function init(){
  await updateCatalog();
}

init();


//Display current values of price range filters
document.querySelectorAll('.priceSlider').forEach((slider) => {
    const valueDisplay = slider.parentElement.querySelector('.slider-value');

    slider.addEventListener('input', () => {
      valueDisplay.textContent = slider.value;
    });
  });

searchContainer.addEventListener("submit", (e) => {
  e.preventDefault(); // Prevents the browser from reloading the page
  updateCatalog();
});

const priceSort = document.getElementById("priceSort");

// Reads "price_asc" or "price_desc"
const currentSort = priceSort.value;

// Automatically refresh when the user changes the dropdown
priceSort.addEventListener("change", updateCatalog);
  

//Create catalog result card
async function createResultCard(productObject){
   const rCard = document.createElement("div");
  rCard.classList.add("resultCard");
  rCard.innerHTML = `
    <div class="cardImgContainer">
      <img class="productImg" src="resources/images/productImg/blueHoodie.png">
    </div>
    <div class="cardInfoContainer">
      <p class="productTitle">Title</p>
      <p class="productPrice">$0.00</p>
      <p class="productBrand">Brand</p>
    </div>
  `
  const title = rCard.querySelector(".productTitle");
  const brand = rCard.querySelector(".productBrand");
  const price = rCard.querySelector(".productPrice");
  const productImg = rCard.querySelector(".productImg");

  title.textContent = productObject.name;
  brand.textContent = productObject.brand;
  price.textContent = productObject.price;
  productImg.src = productObject.image_url;

  rCard.addEventListener("click", () => createProductCard(productObject))

  
  results.appendChild(rCard);

}

//Create product view popup
async function createProductCard(productObject) {
  const pCard = document.createElement("div");
  pCard.classList.add("productViewCard");
  pCard.innerHTML = `
                <button class="closeProductCard">X</button>
                <div class="productInfo">
                    <div class="productCardImgContainer">
                        <img class="productCardImg">
                    </div>
                    
                </div>
                <div class="orderInfo">
                    <div class="productCardInfoContainer">
                        <p class="productCardTitle">Title</p>
                        <p class="productCardBrand">Brand</p>
                        <p class="productCardPrice">$0.00</p>
                    </div>
                    <p class="productDescription">
                        Random description of the item, should be decently long to fill up space.
                    </p>
                    <p class="stockInfo"><span class="productCardStock">In Stock</span> (<span class="qty">35</span> remaining)</p>

                    <div class="orderSelect">
                        <div class="quantitySelectContainer">
                            <button type="button" id="quantityDown">−</button>
                                <input class="quantitySelect" type="number" min="1" max="100" value="1">
                            <button type="button" id="quantityUp">+</button>
                        </div>
                        <button class="addOrderToCart">Add to Cart</button>
                    </div>
                </div>

`;

  const title = pCard.querySelector(".productCardTitle");
  const brand = pCard.querySelector(".productCardBrand");
  const price = pCard.querySelector(".productCardPrice");
  const description = pCard.querySelector(".productDescription");
  const productCardImg = pCard.querySelector(".productCardImg");

  //Fill out information
  title.textContent = productObject.name;
  brand.textContent = productObject.brand;
  price.textContent = productObject.price;
  description.textContent = productObject.description;
  productCardImg.src = productObject.image_url;



  //Actual number of items in stock
  const qty = pCard.querySelector(".qty");
  qty.textContent = productObject.quantity;

  //Stock status (In or Out of stock)
  const productCardStock = pCard.querySelector(".productCardStock");
  if(!productObject.in_stock){
    productCardStock.textContent = productObject.stock_label;
    productCardStock.style.color = "red";
  }
  else if(productObject.low_stock){
    productCardStock.textContent = productObject.stock_label;
    productCardStock.style.color = "orange";
  }
  else{
    productCardStock.textContent = productObject.stock_label;
    productCardStock.style.color = "green";
  }

  //Add to cart
  const addOrderToCart = pCard.querySelector(".addOrderToCart");
  addOrderToCart.addEventListener("click", addToCart)

  //Close productCard
  const closeProductCard = pCard.querySelector(".closeProductCard");
  closeProductCard.addEventListener("click", () => {
    document.querySelector(".productViewCard").remove();
  })

  const numberInput = pCard.querySelector(".quantitySelect");

  pCard.querySelector("#quantityUp").addEventListener("click", () => {
    numberInput.stepUp();
  });

  pCard.querySelector("#quantityDown").addEventListener("click", () => {
    numberInput.stepDown();
  });

  document.body.appendChild(pCard);

}

function addToCart(){
  console.log("Added to cart")
}


async function fetchProducts(){
  //Establish filters
  let categories = [];
  let brands = [];

  //Populate filter lists
  let catInputs = document.querySelectorAll('input[name="category"]:checked');
  catInputs.forEach((input) => {
    categories.push(input.value)
  })

  let brandInputs = document.querySelectorAll('input[name="brand"]:checked');
  brandInputs.forEach((input) => {
    brands.push(input.value)
  })

  const minPrice = document.getElementById("minPrice")?.value;
  const maxPrice = document.getElementById("maxPrice")?.value;
  const search = document.getElementById("searchBar")?.value;
  const sortBy = document.getElementById("priceSort")?.value;

  //Build the URL query string
  const params = new URLSearchParams();
  categories.forEach((c) => params.append("category", c));
  brands.forEach((b) => params.append("brand", b));

  if (minPrice !== undefined && minPrice !== "") {
    params.set("min_price", minPrice);
  }
  if (maxPrice !== undefined && maxPrice !== "") {
    params.set("max_price", maxPrice);
  }
  if (search !== undefined && search !== "") {
    params.set("search", search);
  }
  if (sortBy) {
    params.set("sort_by", sortBy);
  }


  const query = params.toString();
  const url = query ? `${API_BASE}/products?${query}` : `${API_BASE}/products`;

  // Call Flask and return the parsed JSON
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP error: ${response.status}`);
  }

  return await response.json(); // { products, count, facets }


}

async function updateCatalog(){
  try {
    const data = await fetchProducts();
    renderProducts(data.products);
  } catch (err) {
    console.error("Failed to load products:", err);
  }
}

async function renderProducts(products){
  results.replaceChildren();
  for(const p of products){
    await createResultCard(p);
  }
}

async function search(){
  updateCatalog();
}

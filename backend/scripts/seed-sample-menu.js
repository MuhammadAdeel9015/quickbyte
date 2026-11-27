const { createSupabaseClient } = require("../config/supabase");

const SAMPLE_CATEGORIES = ["Burgers", "Pizza", "Pakistani Food", "Drinks"];

const SAMPLE_MENU_ITEMS = [
  {
    id: "QB-SAMPLE-ZINGER-BURGER",
    name: "Zinger Burger",
    category: "Burgers",
    price: 850,
    description: "Crispy seasoned chicken fillet with fresh lettuce and creamy house sauce.",
    image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=85",
    available: true
  },
  {
    id: "QB-SAMPLE-CHICKEN-BURGER",
    name: "Chicken Burger",
    category: "Burgers",
    price: 750,
    description: "Juicy grilled chicken, crisp lettuce, tomato, and a light pepper mayo.",
    image: "https://images.unsplash.com/photo-1553979459-d2229ba7433b?auto=format&fit=crop&w=900&q=85",
    available: true
  },
  {
    id: "QB-SAMPLE-CHICKEN-PIZZA",
    name: "Chicken Pizza",
    category: "Pizza",
    price: 1200,
    description: "Oven-baked pizza topped with chicken, mozzarella, peppers, and herbs.",
    image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=85",
    available: true
  },
  {
    id: "QB-SAMPLE-BIRYANI",
    name: "Biryani",
    category: "Pakistani Food",
    price: 650,
    description: "Fragrant basmati rice layered with spiced chicken and served with raita.",
    image: "https://images.unsplash.com/photo-1563379091339-03246963d51a?auto=format&fit=crop&w=900&q=85",
    available: true
  },
  {
    id: "QB-SAMPLE-CHICKEN-KARAHI",
    name: "Chicken Karahi",
    category: "Pakistani Food",
    price: 1800,
    description: "Chicken simmered with tomatoes, ginger, green chilli, and karahi spices.",
    image: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85",
    available: true
  },
  {
    id: "QB-SAMPLE-FRIES",
    name: "Fries",
    category: "Burgers",
    price: 300,
    description: "Golden, crispy fries finished with a pinch of seasoning.",
    image: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=900&q=85",
    available: true
  },
  {
    id: "QB-SAMPLE-COLD-DRINK",
    name: "Cold Drink",
    category: "Drinks",
    price: 150,
    description: "A chilled soft drink to enjoy with your meal.",
    image: "https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=900&q=85",
    available: true
  }
];

async function seedSampleMenu(client) {
  const { data: currentCategories, error: categoryReadError } = await client
    .from("menu_categories")
    .select("name");
  if (categoryReadError) throw new Error(`Could not read menu categories: ${categoryReadError.message}`);

  const categoryNames = new Set((currentCategories || []).map((category) => String(category.name).toLowerCase()));
  const missingCategories = SAMPLE_CATEGORIES
    .filter((name) => !categoryNames.has(name.toLowerCase()))
    .map((name) => ({ name }));

  if (missingCategories.length) {
    const { error } = await client.from("menu_categories").insert(missingCategories);
    if (error) throw new Error(`Could not add menu categories: ${error.message}`);
  }

  const { error: itemError } = await client.from("menu_items").upsert(SAMPLE_MENU_ITEMS, {
    onConflict: "id",
    ignoreDuplicates: true
  });
  if (itemError) throw new Error(`Could not add sample menu items: ${itemError.message}`);

  return {
    categoriesAdded: missingCategories.length,
    menuItemsProcessed: SAMPLE_MENU_ITEMS.length
  };
}

if (require.main === module) {
  seedSampleMenu(createSupabaseClient())
    .then(({ categoriesAdded, menuItemsProcessed }) => {
      console.log(`Menu seed complete: ${categoriesAdded} categories added; ${menuItemsProcessed} sample items ensured.`);
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}

module.exports = { SAMPLE_CATEGORIES, SAMPLE_MENU_ITEMS, seedSampleMenu };

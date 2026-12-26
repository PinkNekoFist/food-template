// Page settings. After you save a change, GitHub updates the page within a few minutes.
window.CONFIG = {
  title: '我的口袋名單',

  // Starting points for distances. To copy coordinates, right-click a spot in Google Maps.
  // The first one is the default. Set this to [] to use the center of all places.
  startPoints: [{ name: '台北車站', lat: 25.0478, lng: 121.517 }],

  // Categories and their colors. The comment after each one says what belongs there; agents follow it when sorting.
  // Choose by what the place mainly sells. Categories not listed here get a color automatically.
  // Available: pink peach yellow red teal mauve blue green sky flamingo lavender gray brown
  categories: {
    小吃: 'peach', // Taiwanese street food: rice cakes, fried chicken, braised snacks, soups, small rice bowls such as lard rice
    便當簡餐: 'blue', // A quick rice meal for one, usually under 200: bento, fried rice, teppanyaki sets
    '麵・餃子': 'yellow', // Noodles, ramen or dumplings are the main dish
    早午餐: 'flamingo', // Breakfast shops and brunch
    日式: 'mauve', // Japanese meals: curry, rice bowls, sushi, omelet rice, ramen
    西式: 'teal', // Pizza, pasta, burgers, sandwiches, steak
    '東南亞・異國': 'green', // Vietnamese, Thai, Indian, Korean and other foreign food not covered above
    '中式・港式': 'sky', // Chinese restaurants, shared stir-fry dishes, roast duck, dim sum, mala stir-fry pots
    '火鍋・燒肉': 'red', // Cooked at your own table: hot pot, yakiniku, Korean barbecue
    串燒: 'brown', // Grilled and served by the kitchen: skewers, yakitori, Taiwanese barbecue
    甜點咖啡: 'pink', // Cafes, desserts, bakeries, ice, fruit and drinks
    餐酒館: 'lavender', // Bistros and bars where alcohol is a main draw
    宵夜: 'gray', // Open past 23:00. Goes last, unless the place has no clear food type
  },

  // Price ranges per person and the currency symbol. If you change a range, use the same text for price in places.json.
  prices: ['200 以下', '200–400', '400–600', '600 以上'],
  currency: '$',

  // Time zone used to tell whether a place is open, e.g. 'Asia/Tokyo' for Japan.
  timeZone: 'Asia/Taipei',

  // Optional. Leave it empty to use the free OpenStreetMap, which needs no key.
  // With a key, the page uses Google Maps and shows Google's photos and reviews.
  // First read docs/google-maps.en.md and set daily limits to avoid charges.
  googleMapsKey: '',
  googleListPhotos: true, // show Google photos in the list; false saves most of the quota
  language: 'zh-TW',
  region: 'TW',

  // Optional. The address of your Cloudflare Worker, for visited marks, notes, friends who sign in
  // and adding places on the page.
  // See docs/sync.en.md. Leave it empty to turn these off.
  syncUrl: '',
};

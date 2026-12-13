// Starter recipes: the household's current rotation. Ingredient lists are a
// first draft for the shopping list ("qty|item|aisle") and are meant to be
// edited in the app. Quantities are for the whole dish, for 4 people; dishes
// with `nights: 2` make enough for a second night of leftovers. Aisle codes:
// P produce, M meat & fish, D dairy & chilled, B bakery, S pantry, F frozen,
// O other.
//
// `cooked: true` marks the dishes already ticked off in the paper plan, so the
// week suggestions start with the ones not had yet.

export const SEED = [
  { name: 'Soupe corail et coco + pizza', cat: 'soup', ing: [
    '250 g|Red lentils|S', '1 can|Coconut milk|S', '2|Carrots|P', '1|Onion|P', '|Garlic|P', '|Curry powder|S', '|Stock|S',
    '1|Pizza dough|D', '125 g|Mozzarella|D', '|Tomato sauce|S', '|Ham|D'] },
  { name: 'Soupe butternut (+ lentilles) + garlic bread', cat: 'soup', ing: [
    '1|Butternut squash|P', '1|Onion|P', '100 g|Red lentils|S', '|Stock|S', '|Crème fraîche|D',
    '1|Baguette|B', '|Butter|D', '|Garlic|P', '|Parsley|P'] },
  { name: 'Soupe légumes non mixée', notes: 'Leeks, potatoes, carrots, onions.', cat: 'soup', ing: [
    '2|Leeks|P', '4|Potatoes|P', '3|Carrots|P', '2|Onions|P', '|Stock|S'] },
  { name: 'Soupe de carottes curry + lentilles', cat: 'soup', ing: [
    '800 g|Carrots|P', '1|Onion|P', '100 g|Red lentils|S', '1/2 can|Coconut milk|S', '|Curry powder|S', '|Stock|S'] },
  { name: 'Soupe d’épinards pommes de terre', cat: 'soup', ing: [
    '400 g|Spinach|P', '3|Potatoes|P', '1|Onion|P', '|Crème fraîche|D', '|Stock|S'] },
  { name: 'Soupe champignons', cat: 'soup', ing: [
    '500 g|Mushrooms|P', '1|Onion|P', '2|Potatoes|P', '|Garlic|P', '|Crème fraîche|D', '|Stock|S'] },
  { name: 'Soupe poireaux pommes de terre', cat: 'soup', cooked: true, ing: [
    '3|Leeks|P', '4|Potatoes|P', '|Crème fraîche|D', '|Stock|S'] },
  { name: 'Soupe brocoli pomme de terre', cat: 'soup', ing: [
    '1|Broccoli|P', '2|Potatoes|P', '1|Onion|P', '|Cream cheese|D', '|Stock|S'] },

  { name: 'Filet de poulet + sauce et riz', src: 'nyt', cat: 'meat', ing: [
    '600 g|Chicken breasts|M', '2|Shallots|P', '|Crème fraîche|D', '|Mustard|S', '1|Lemon|P', '|Rice|S', '|Stock|S'] },
  { name: 'Poisson pané + asperges/haricots verts et riz/pommes de terre sautées', cat: 'fish', cooked: true, ing: [
    '1 pack|Breaded fish|F', '400 g|Green beans or asparagus|P', '|Rice or potatoes|S', '1|Lemon|P'] },
  { name: 'Sheet pan gnocchi, brocoli et chair à saucisse', src: 'nyt', cat: 'pasta', ing: [
    '500 g|Gnocchi|D', '1|Broccoli|P', '400 g|Sausage meat|M', '1|Red onion|P', '|Parmesan|D'] },
  { name: 'Baked gnocchi with tomato sauce', src: 'nyt', cat: 'pasta', nights: 2, cooked: true, ing: [
    '1.5 kg|Gnocchi|D', '3 cans|Crushed tomatoes|S', '375 g|Mozzarella|D', '|Parmesan|D', '|Garlic|P', '|Basil|P'] },
  { name: 'Chili végétarien avec œufs et cheddar', src: 'nyt', cat: 'veggie', nights: 2, ing: [
    '3 cans|Kidney beans|S', '3 cans|Crushed tomatoes|S', '2|Bell peppers|P', '2|Onions|P', '|Cumin|S', '|Chili powder|S',
    '8|Eggs|D', '200 g|Cheddar|D', '|Cilantro|P'] },
  { name: 'Croque monsieur béchamel + salade', cat: 'fun', ing: [
    '1|Sandwich bread|B', '6 slices|Ham|D', '200 g|Grated Gruyère|D', '500 ml|Milk|D', '|Butter|D', '|Flour|S', '1|Lettuce|P'] },
  { name: 'Soirée crêpes', cat: 'fun', ing: [
    '|Flour|S', '6|Eggs|D', '1 l|Milk|D', '|Butter|D', '|Ham|D', '200 g|Grated Emmental|D', '|Mushrooms|P', '|Chocolate spread|S', '|Sugar|S'] },
  { name: 'Tacos night pulled pork', cat: 'texmex', tags: ['weekend'], ing: [
    '1.2 kg|Pork shoulder|M', '|BBQ sauce|S', '|Tortillas|S', '1/2|Red cabbage|P', '1|Red onion|P', '2|Limes|P',
    '|Cilantro|P', '2|Avocados|P', '|Sour cream|D'] },
  { name: 'Hachis Parmentier', cat: 'bake', nights: 2, ing: [
    '800 g|Ground beef|M', '1.5 kg|Potatoes|P', '2|Onions|P', '400 ml|Milk|D', '|Butter|D', '200 g|Grated Gruyère|D'] },
  { name: 'Quiche lorraine', cat: 'bake', ing: [
    '1|Shortcrust pastry|D', '200 g|Lardons|D', '3|Eggs|D', '200 ml|Crème fraîche|D', '100 g|Grated Gruyère|D', '1|Lettuce|P'] },
  { name: 'Salade de riz', cat: 'salad', ing: [
    '300 g|Rice|S', '2 cans|Tuna|S', '4|Tomatoes|P', '1 can|Sweet corn|S', '4|Eggs|D', '1|Bell pepper|P', '|Olives|S'] },
  { name: 'Rigatoni al forno + salade composée', cat: 'pasta', nights: 2, ing: [
    '750 g|Rigatoni|S', '2 jars|Passata|S', '450 g|Sausage meat|M', '375 g|Mozzarella|D', '|Parmesan|D',
    '1|Lettuce|P', '250 g|Cherry tomatoes|P', '1|Cucumber|P'] },
  { name: 'Sheet pan brocoli, oignons, feta, olives', cat: 'veggie', ing: [
    '2|Broccoli|P', '2|Red onions|P', '200 g|Feta|D', '|Olives|S', '1|Lemon|P'] },
  { name: 'Gratin chou-fleur brocoli béchamel jambon', cat: 'bake', nights: 2, cooked: true, ing: [
    '2|Cauliflowers|P', '1|Broccoli|P', '6 slices|Ham|D', '750 ml|Milk|D', '|Butter|D', '|Flour|S', '200 g|Grated Gruyère|D'] },
  { name: 'Gratin chou-fleur gorgonzola noix', src: 'cookomix', cat: 'bake', nights: 2, ing: [
    '2|Cauliflowers|P', '200 g|Gorgonzola|D', '75 g|Walnuts|S', '400 ml|Milk|D', '300 ml|Crème fraîche|D'] },
  { name: 'Pâtes et poulet sauce Alfredo + salade', cat: 'pasta', nights: 2, ing: [
    '800 g|Tagliatelle|S', '800 g|Chicken breasts|M', '600 ml|Crème fraîche|D', '150 g|Parmesan|D', '|Butter|D', '|Garlic|P', '1|Lettuce|P'] },
  { name: 'Gratin dauphinois', cat: 'bake', nights: 2, ing: [
    '1.5 kg|Potatoes|P', '500 ml|Crème fraîche|D', '250 ml|Milk|D', '|Garlic|P', '|Nutmeg|S'] },
  { name: 'Cordons bleus', cat: 'meat', ing: [
    '4|Cordon bleu cutlets|M', '|Potatoes|P', '1|Lettuce|P'] },
  { name: 'Spaghettis bolognaise + salade', cat: 'pasta', nights: 2, ing: [
    '1 kg|Spaghetti|S', '800 g|Ground beef|M', '3 cans|Crushed tomatoes|S', '2|Onions|P', '2|Carrots|P', '|Garlic|P', '|Parmesan|D', '1|Lettuce|P'] },
  { name: 'Pâtes au thon', cat: 'pasta', nights: 2, ing: [
    '1 kg|Pasta|S', '3 cans|Tuna|S', '2 jars|Passata|S', '2|Onions|P', '|Garlic|P'] },
  { name: 'Salade pâtes tomates cerises comté', cat: 'salad', ing: [
    '400 g|Fusilli|S', '250 g|Cherry tomatoes|P', '150 g|Comté|D', '|Basil|P'] },
  { name: 'Salade tomate burrata + pain à l’ail', cat: 'salad', ing: [
    '6|Tomatoes|P', '2|Burrata|D', '|Basil|P', '1|Baguette|B', '|Butter|D', '|Garlic|P'] },
  { name: 'Curry de pois chiches + riz', cat: 'veggie', nights: 2, ing: [
    '3 cans|Chickpeas|S', '2 cans|Coconut milk|S', '1 can|Crushed tomatoes|S', '2|Onions|P', '|Garlic|P', '|Ginger|P',
    '|Curry powder|S', '300 g|Spinach|P', '|Rice|S'] },
  { name: 'Bœuf bourguignon', src: 'nyt', cat: 'meat', tags: ['weekend'], nights: 2, ing: [
    '1.5 kg|Stewing beef|M', '1 bottle|Red wine|O', '200 g|Lardons|D', '4|Carrots|P', '250 g|Mushrooms|P',
    '|Pearl onions|F', '|Bouquet garni|P', '|Flour|S', '|Potatoes or pasta|P'] },
  { name: 'Bol riz cantonnais', cat: 'veggie', ing: [
    '300 g|Rice|S', '4|Eggs|D', '200 g|Diced ham|D', '200 g|Peas|F', '|Spring onions|P', '|Soy sauce|S'] },
  { name: 'Pizza bagel + brocolis', cat: 'fun', ing: [
    '6|Bagels|B', '|Tomato sauce|S', '200 g|Grated mozzarella|D', '|Pepperoni or ham|D', '1|Broccoli|P'] },
  { name: 'Chicken fajitas', cat: 'texmex', ing: [
    '600 g|Chicken breasts|M', '3|Bell peppers|P', '1|Onion|P', '|Tortillas|S', '|Fajita seasoning|S', '|Sour cream|D',
    '2|Avocados|P', '2|Limes|P', '|Cheddar|D'] },
  { name: 'Chicken quesadillas', cat: 'texmex', ing: [
    '400 g|Chicken breasts|M', '|Tortillas|S', '200 g|Cheddar|D', '1|Bell pepper|P', '1 can|Sweet corn|S', '|Salsa|S', '|Sour cream|D'] },
  { name: 'Burgers', cat: 'fun', ing: [
    '4|Burger buns|B', '4|Beef patties|M', '|Sliced cheddar|D', '1|Lettuce|P', '2|Tomatoes|P', '1|Red onion|P',
    '|Pickles|S', '|Fries|F'] },
  { name: 'Risotto champignons', cat: 'veggie', ing: [
    '300 g|Arborio rice|S', '400 g|Mushrooms|P', '2|Shallots|P', '|White wine|O', '|Stock|S', '80 g|Parmesan|D', '|Butter|D'] },
  { name: 'Lasagnes', cat: 'bake', nights: 2, ing: [
    '1 pack|Lasagne sheets|S', '800 g|Ground beef|M', '3 cans|Crushed tomatoes|S', '1|Onion|P', '750 ml|Milk|D', '|Butter|D',
    '|Flour|S', '250 g|Grated mozzarella|D', '|Parmesan|D'] },
  { name: 'Feuilleté saucisse', cat: 'bake', ing: [
    '2|Puff pastry sheets|D', '400 g|Sausage meat|M', '1|Onion|P', '1|Egg|D', '|Mustard|S', '1|Lettuce|P'] },
  { name: 'Sunday sauce', src: 'nyt', cat: 'pasta', tags: ['weekend'], nights: 2, ing: [
    '500 g|Italian sausages|M', '500 g|Pork ribs|M', '4 cans|Crushed tomatoes|S', '1|Onion|P', '|Garlic|P',
    '|Basil|P', '1 kg|Rigatoni|S', '|Parmesan|D'] },
  { name: 'Spaghetti carbonara', cat: 'pasta', ing: [
    '500 g|Spaghetti|S', '200 g|Guanciale or lardons|D', '4|Eggs|D', '80 g|Pecorino or Parmesan|D'] },
  { name: 'Purée + protéine', notes: 'Protein of your choice: sausages, ham, fish…', cat: 'meat', ing: [
    '1 kg|Potatoes|P', '250 ml|Milk|D', '|Butter|D', '|Protein of your choice|M'] },
  { name: 'Boulettes de dinde + courgettes + poivrons', cat: 'meat', ing: [
    '500 g|Ground turkey|M', '2|Zucchini|P', '2|Bell peppers|P', '1|Onion|P', '1|Egg|D', '|Breadcrumbs|S', '|Rice or couscous|S'] },
  { name: 'Pork chops', src: 'nyt', cat: 'meat', ing: [
    '4|Pork chops|M', '|Garlic|P', '|Thyme|S', '|Butter|D', '|Potatoes|P'] },
  { name: 'Salade pommes de terre, haricots verts, thon, œufs durs, gruyère, mayo maison', cat: 'salad', ing: [
    '800 g|Potatoes|P', '300 g|Green beans|P', '2 cans|Tuna|S', '7|Eggs|D', '100 g|Gruyère|D', '|Mustard|S', '|Oil|S'] },
  { name: 'Gratin de pommes de terre', src: 'nyt', cat: 'bake', nights: 2, ing: [
    '1.5 kg|Potatoes|P', '500 ml|Crème fraîche|D', '200 g|Grated Gruyère|D', '|Garlic|P', '|Thyme|S'] },
];

// Things most kitchens never run out of: shown as a quick pantry check rather
// than in the shopping list itself. Editable in the app.
export const STAPLES = [
  'Salt', 'Pepper', 'Oil', 'Olive oil', 'Flour', 'Sugar', 'Stock', 'Mustard', 'Vinegar',
  'Curry powder', 'Cumin', 'Nutmeg', 'Thyme', 'Paprika', 'Soy sauce', 'Fajita seasoning', 'Chili powder',
];

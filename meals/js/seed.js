// Starter recipes: the household's current rotation. Ingredient lists are a
// first draft for the shopping list ("qty|item|aisle") and are meant to be
// edited in the app. Aisle codes: P produce, M meat & fish, D dairy & chilled,
// B bakery, S pantry, F frozen, O other.
//
// `cooked: true` marks the dishes already ticked off in the paper plan, so the
// week suggestions start with the ones not had yet.

export const SEED = [
  { name: 'Soupe corail et coco + pizza', cat: 'soup', ing: [
    '250 g|Lentilles corail|S', '400 ml|Lait de coco|S', '2|Carottes|P', '1|Oignon|P', '|Ail|P', '|Curry|S', '|Bouillon|S',
    '1|Pâte à pizza|D', '1|Mozzarella|D', '|Sauce tomate|S', '|Jambon|D'] },
  { name: 'Soupe butternut (+ lentilles) + garlic bread', cat: 'soup', ing: [
    '1|Butternut|P', '1|Oignon|P', '100 g|Lentilles corail|S', '|Bouillon|S', '|Crème fraîche|D',
    '1|Baguette|B', '|Beurre|D', '|Ail|P', '|Persil|P'] },
  { name: 'Soupe légumes non mixée', notes: 'Poireaux, pommes de terre, carottes, oignons.', cat: 'soup', ing: [
    '2|Poireaux|P', '4|Pommes de terre|P', '3|Carottes|P', '2|Oignons|P', '|Bouillon|S'] },
  { name: 'Soupe de carottes curry + lentilles', cat: 'soup', ing: [
    '800 g|Carottes|P', '1|Oignon|P', '100 g|Lentilles corail|S', '200 ml|Lait de coco|S', '|Curry|S', '|Bouillon|S'] },
  { name: 'Soupe d’épinards pommes de terre', cat: 'soup', ing: [
    '400 g|Épinards|P', '3|Pommes de terre|P', '1|Oignon|P', '|Crème fraîche|D', '|Bouillon|S'] },
  { name: 'Soupe champignons', cat: 'soup', ing: [
    '500 g|Champignons de Paris|P', '1|Oignon|P', '2|Pommes de terre|P', '|Ail|P', '|Crème fraîche|D', '|Bouillon|S'] },
  { name: 'Soupe poireaux pommes de terre', cat: 'soup', cooked: true, ing: [
    '3|Poireaux|P', '4|Pommes de terre|P', '|Crème fraîche|D', '|Bouillon|S'] },
  { name: 'Soupe brocoli pomme de terre', cat: 'soup', ing: [
    '1|Brocoli|P', '2|Pommes de terre|P', '1|Oignon|P', '|Fromage frais|D', '|Bouillon|S'] },

  { name: 'Filet de poulet + sauce et riz', src: 'nyt', cat: 'meat', ing: [
    '600 g|Filets de poulet|M', '2|Échalotes|P', '|Crème fraîche|D', '|Moutarde|S', '1|Citron|P', '|Riz|S', '|Bouillon|S'] },
  { name: 'Poisson pané + asperges/haricots verts et riz/pommes de terre sautées', cat: 'fish', cooked: true, ing: [
    '1 boîte|Poisson pané|F', '400 g|Haricots verts ou asperges|P', '|Riz ou pommes de terre|S', '1|Citron|P'] },
  { name: 'Sheet pan gnocchi, brocoli et chair à saucisse', src: 'nyt', cat: 'pasta', ing: [
    '500 g|Gnocchi|D', '1|Brocoli|P', '400 g|Chair à saucisse|M', '1|Oignon rouge|P', '|Parmesan|D'] },
  { name: 'Baked gnocchi with tomato sauce', src: 'nyt', cat: 'pasta', cooked: true, ing: [
    '1 kg|Gnocchi|D', '800 g|Tomates concassées|S', '250 g|Mozzarella|D', '|Parmesan|D', '|Ail|P', '|Basilic|P'] },
  { name: 'Chili végétarien avec œufs et cheddar', src: 'nyt', cat: 'veggie', ing: [
    '2 boîtes|Haricots rouges|S', '800 g|Tomates concassées|S', '1|Poivron|P', '1|Oignon|P', '|Cumin|S', '|Piment / chili|S',
    '6|Œufs|D', '150 g|Cheddar|D', '|Coriandre|P'] },
  { name: 'Croque monsieur béchamel + salade', cat: 'fun', ing: [
    '1|Pain de mie|B', '6 tranches|Jambon|D', '200 g|Gruyère râpé|D', '50 cl|Lait|D', '|Beurre|D', '|Farine|S', '1|Salade|P'] },
  { name: 'Soirée crêpes', cat: 'fun', ing: [
    '|Farine|S', '6|Œufs|D', '1 l|Lait|D', '|Beurre|D', '|Jambon|D', '200 g|Emmental râpé|D', '|Champignons de Paris|P', '|Pâte à tartiner|S', '|Sucre|S'] },
  { name: 'Tacos night pulled pork', cat: 'texmex', tags: ['weekend'], ing: [
    '1.2 kg|Échine de porc|M', '|Sauce barbecue|S', '|Tortillas|S', '1/2|Chou rouge|P', '1|Oignon rouge|P', '2|Citrons verts|P',
    '|Coriandre|P', '2|Avocats|P', '|Crème fraîche|D'] },
  { name: 'Hachis Parmentier', cat: 'bake', ing: [
    '500 g|Bœuf haché|M', '1 kg|Pommes de terre|P', '1|Oignon|P', '25 cl|Lait|D', '|Beurre|D', '150 g|Gruyère râpé|D'] },
  { name: 'Quiche lorraine', cat: 'bake', ing: [
    '1|Pâte brisée|D', '200 g|Lardons|D', '3|Œufs|D', '20 cl|Crème fraîche|D', '100 g|Gruyère râpé|D', '1|Salade|P'] },
  { name: 'Salade de riz', cat: 'salad', ing: [
    '300 g|Riz|S', '2 boîtes|Thon|S', '4|Tomates|P', '1 boîte|Maïs|S', '4|Œufs|D', '1|Poivron|P', '|Olives|S'] },
  { name: 'Rigatoni al forno + salade composée', cat: 'pasta', ing: [
    '500 g|Rigatoni|S', '700 g|Passata|S', '300 g|Chair à saucisse|M', '250 g|Mozzarella|D', '|Parmesan|D',
    '1|Salade|P', '250 g|Tomates cerises|P', '1|Concombre|P'] },
  { name: 'Sheet pan brocoli, oignons, feta, olives', cat: 'veggie', ing: [
    '2|Brocolis|P', '2|Oignons rouges|P', '200 g|Feta|D', '|Olives|S', '1|Citron|P'] },
  { name: 'Gratin chou-fleur brocoli béchamel jambon', cat: 'bake', cooked: true, ing: [
    '1|Chou-fleur|P', '1|Brocoli|P', '4 tranches|Jambon|D', '50 cl|Lait|D', '|Beurre|D', '|Farine|S', '150 g|Gruyère râpé|D'] },
  { name: 'Gratin chou-fleur gorgonzola noix', src: 'cookomix', cat: 'bake', ing: [
    '1|Chou-fleur|P', '150 g|Gorgonzola|D', '50 g|Noix|S', '30 cl|Lait|D', '20 cl|Crème fraîche|D'] },
  { name: 'Pâtes et poulet sauce Alfredo + salade', cat: 'pasta', ing: [
    '400 g|Tagliatelles|S', '400 g|Filets de poulet|M', '30 cl|Crème fraîche|D', '100 g|Parmesan|D', '|Beurre|D', '|Ail|P', '1|Salade|P'] },
  { name: 'Gratin dauphinois', cat: 'bake', ing: [
    '1.2 kg|Pommes de terre|P', '50 cl|Crème fraîche|D', '25 cl|Lait|D', '|Ail|P', '|Muscade|S'] },
  { name: 'Cordons bleus', cat: 'meat', ing: [
    '4|Cordons bleus|M', '|Pommes de terre|P', '1|Salade|P'] },
  { name: 'Spaghettis bolognaise + salade', cat: 'pasta', ing: [
    '500 g|Spaghettis|S', '500 g|Bœuf haché|M', '800 g|Tomates concassées|S', '1|Oignon|P', '1|Carottes|P', '|Ail|P', '|Parmesan|D', '1|Salade|P'] },
  { name: 'Pâtes au thon', cat: 'pasta', ing: [
    '500 g|Pâtes|S', '2 boîtes|Thon|S', '700 g|Passata|S', '1|Oignon|P', '|Ail|P'] },
  { name: 'Salade pâtes tomates cerises comté', cat: 'salad', ing: [
    '400 g|Fusilli|S', '250 g|Tomates cerises|P', '150 g|Comté|D', '|Basilic|P'] },
  { name: 'Salade tomate burrata + pain à l’ail', cat: 'salad', ing: [
    '6|Tomates|P', '2|Burrata|D', '|Basilic|P', '1|Baguette|B', '|Beurre|D', '|Ail|P'] },
  { name: 'Curry de pois chiches + riz', cat: 'veggie', ing: [
    '2 boîtes|Pois chiches|S', '400 ml|Lait de coco|S', '400 g|Tomates concassées|S', '1|Oignon|P', '|Ail|P', '|Gingembre|P',
    '|Curry|S', '200 g|Épinards|P', '|Riz|S'] },
  { name: 'Bœuf bourguignon', src: 'nyt', cat: 'meat', tags: ['weekend'], ing: [
    '1.5 kg|Bœuf à braiser|M', '75 cl|Vin rouge|O', '200 g|Lardons|D', '4|Carottes|P', '250 g|Champignons de Paris|P',
    '|Oignons grelots|F', '|Bouquet garni|P', '|Farine|S', '|Pommes de terre ou pâtes|P'] },
  { name: 'Bol riz cantonnais', cat: 'veggie', ing: [
    '300 g|Riz|S', '4|Œufs|D', '200 g|Jambon en dés|D', '200 g|Petits pois|F', '|Oignons nouveaux|P', '|Sauce soja|S'] },
  { name: 'Pizza bagel + brocolis', cat: 'fun', ing: [
    '6|Bagels|B', '|Sauce tomate|S', '200 g|Mozzarella râpée|D', '|Pepperoni ou jambon|D', '1|Brocoli|P'] },
  { name: 'Chicken fajitas', cat: 'texmex', ing: [
    '600 g|Filets de poulet|M', '3|Poivrons|P', '1|Oignon|P', '|Tortillas|S', '|Épices fajitas|S', '|Crème fraîche|D',
    '2|Avocats|P', '2|Citrons verts|P', '|Cheddar|D'] },
  { name: 'Chicken quesadillas', cat: 'texmex', ing: [
    '400 g|Filets de poulet|M', '|Tortillas|S', '200 g|Cheddar|D', '1|Poivron|P', '1 boîte|Maïs|S', '|Salsa|S', '|Crème fraîche|D'] },
  { name: 'Burgers', cat: 'fun', ing: [
    '4|Pains burger|B', '4|Steaks hachés|M', '|Cheddar en tranches|D', '1|Salade|P', '2|Tomates|P', '1|Oignon rouge|P',
    '|Cornichons|S', '|Frites|F'] },
  { name: 'Risotto champignons', cat: 'veggie', ing: [
    '300 g|Riz arborio|S', '400 g|Champignons de Paris|P', '2|Échalotes|P', '|Vin blanc|O', '|Bouillon|S', '80 g|Parmesan|D', '|Beurre|D'] },
  { name: 'Lasagnes', cat: 'bake', ing: [
    '1|Feuilles de lasagne|S', '500 g|Bœuf haché|M', '800 g|Tomates concassées|S', '1|Oignon|P', '50 cl|Lait|D', '|Beurre|D',
    '|Farine|S', '200 g|Mozzarella râpée|D', '|Parmesan|D'] },
  { name: 'Feuilleté saucisse', cat: 'bake', ing: [
    '2|Pâte feuilletée|D', '400 g|Chair à saucisse|M', '1|Oignon|P', '1|Œufs|D', '|Moutarde|S', '1|Salade|P'] },
  { name: 'Sunday sauce', src: 'nyt', cat: 'pasta', tags: ['weekend'], ing: [
    '500 g|Saucisses italiennes|M', '500 g|Travers de porc|M', '1.6 kg|Tomates concassées|S', '1|Oignon|P', '|Ail|P',
    '|Basilic|P', '500 g|Rigatoni|S', '|Parmesan|D'] },
  { name: 'Spaghetti carbonara', cat: 'pasta', ing: [
    '500 g|Spaghettis|S', '200 g|Guanciale ou lardons|D', '4|Œufs|D', '80 g|Pecorino ou parmesan|D'] },
  { name: 'Purée + protéine', notes: 'Protéine au choix : saucisses, jambon, poisson…', cat: 'meat', ing: [
    '1 kg|Pommes de terre|P', '25 cl|Lait|D', '|Beurre|D', '|Protéine au choix|M'] },
  { name: 'Boulettes de dinde + courgettes + poivrons', cat: 'meat', ing: [
    '500 g|Dinde hachée|M', '2|Courgettes|P', '2|Poivrons|P', '1|Oignon|P', '1|Œufs|D', '|Chapelure|S', '|Riz ou semoule|S'] },
  { name: 'Pork chops', src: 'nyt', cat: 'meat', ing: [
    '4|Côtes de porc|M', '|Ail|P', '|Thym|S', '|Beurre|D', '|Pommes de terre|P'] },
  { name: 'Salade pommes de terre, haricots verts, thon, œufs durs, gruyère, mayo maison', cat: 'salad', ing: [
    '800 g|Pommes de terre|P', '300 g|Haricots verts|P', '2 boîtes|Thon|S', '7|Œufs|D', '100 g|Gruyère|D', '|Moutarde|S', '|Huile|S'] },
  { name: 'Gratin de pommes de terre', src: 'nyt', cat: 'bake', ing: [
    '1.2 kg|Pommes de terre|P', '40 cl|Crème fraîche|D', '150 g|Gruyère râpé|D', '|Ail|P', '|Thym|S'] },
];

// Things most kitchens never run out of: shown as a quick pantry check rather
// than in the shopping list itself. Editable in the app.
export const STAPLES = [
  'sel', 'poivre', 'huile', 'huile d’olive', 'farine', 'sucre', 'bouillon', 'moutarde', 'vinaigre',
  'curry', 'cumin', 'muscade', 'thym', 'paprika', 'sauce soja', 'épices fajitas', 'piment / chili',
];

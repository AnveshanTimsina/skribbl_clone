import type { Language } from './schemas.js';

export const WORDS_EN: string[] = [
  // Animals
  'dog', 'cat', 'horse', 'cow', 'pig', 'sheep', 'goat', 'chicken', 'duck', 'goose',
  'turkey', 'rabbit', 'mouse', 'rat', 'hamster', 'squirrel', 'fox', 'wolf', 'bear', 'lion',
  'tiger', 'leopard', 'cheetah', 'elephant', 'giraffe', 'zebra', 'hippo', 'rhino', 'monkey', 'gorilla',
  'kangaroo', 'koala', 'panda', 'penguin', 'owl', 'eagle', 'hawk', 'parrot', 'flamingo', 'peacock',
  'swan', 'pigeon', 'crow', 'robin', 'sparrow', 'snake', 'lizard', 'crocodile', 'alligator', 'turtle',
  'frog', 'toad', 'fish', 'shark', 'whale', 'dolphin', 'octopus', 'squid', 'crab', 'lobster',
  'shrimp', 'jellyfish', 'starfish', 'seahorse', 'snail', 'spider', 'ant', 'bee', 'wasp', 'butterfly',
  'caterpillar', 'ladybug', 'dragonfly', 'grasshopper', 'beetle', 'worm', 'bat', 'deer', 'moose', 'camel',
  'donkey', 'llama', 'hedgehog', 'raccoon', 'skunk', 'otter', 'beaver', 'seal', 'walrus', 'ostrich',
  // Food & drink
  'apple', 'banana', 'orange', 'grape', 'strawberry', 'watermelon', 'pineapple', 'lemon', 'lime', 'cherry',
  'peach', 'pear', 'mango', 'kiwi', 'coconut', 'avocado', 'tomato', 'potato', 'carrot', 'onion',
  'garlic', 'pepper', 'cucumber', 'lettuce', 'broccoli', 'corn', 'mushroom', 'pumpkin', 'pea', 'bean',
  'bread', 'cheese', 'butter', 'egg', 'bacon', 'sausage', 'hamburger', 'hotdog', 'pizza', 'sandwich',
  'taco', 'burrito', 'pasta', 'noodle', 'rice', 'soup', 'salad', 'cake', 'cookie', 'donut',
  'cupcake', 'pie', 'muffin', 'pancake', 'waffle', 'ice cream', 'chocolate', 'candy', 'lollipop', 'popcorn',
  'pretzel', 'fries', 'milk', 'coffee', 'tea', 'juice', 'soda', 'water', 'honey', 'jam',
  // Body
  'eye', 'ear', 'nose', 'mouth', 'lip', 'tongue', 'tooth', 'hair', 'beard', 'mustache',
  'hand', 'finger', 'thumb', 'arm', 'elbow', 'shoulder', 'leg', 'knee', 'foot', 'toe',
  'heart', 'brain', 'bone', 'skull', 'face', 'head', 'neck', 'back', 'stomach', 'muscle',
  // Clothing
  'shirt', 'pants', 'shorts', 'dress', 'skirt', 'jacket', 'coat', 'sweater', 'hat', 'cap',
  'scarf', 'glove', 'mitten', 'sock', 'shoe', 'boot', 'sandal', 'belt', 'tie', 'glasses',
  'sunglasses', 'watch', 'ring', 'necklace', 'bracelet', 'earring', 'crown', 'helmet', 'mask', 'umbrella',
  // Household & furniture
  'chair', 'table', 'desk', 'bed', 'couch', 'sofa', 'lamp', 'mirror', 'clock', 'door',
  'window', 'key', 'lock', 'curtain', 'pillow', 'blanket', 'rug', 'carpet', 'shelf', 'drawer',
  'closet', 'fridge', 'oven', 'stove', 'microwave', 'toaster', 'kettle', 'pot', 'pan', 'plate',
  'bowl', 'cup', 'mug', 'glass', 'fork', 'knife', 'spoon', 'bottle', 'jar', 'basket',
  'bucket', 'broom', 'mop', 'vacuum', 'soap', 'towel', 'toothbrush', 'comb', 'brush', 'candle',
  'television', 'radio', 'telephone', 'computer', 'keyboard', 'mouse pad', 'printer', 'camera', 'battery', 'plug',
  // Tools & objects
  'hammer', 'screwdriver', 'wrench', 'saw', 'drill', 'nail', 'screw', 'ladder', 'rope', 'chain',
  'scissors', 'needle', 'thread', 'tape', 'glue', 'pencil', 'pen', 'marker', 'crayon', 'eraser',
  'ruler', 'book', 'notebook', 'paper', 'envelope', 'stamp', 'map', 'globe', 'calendar', 'flag',
  'balloon', 'kite', 'ball', 'dice', 'card', 'puzzle', 'toy', 'doll', 'teddy bear', 'robot',
  'magnet', 'battery', 'flashlight', 'lantern', 'compass', 'binoculars', 'telescope', 'microscope', 'magnifier', 'anchor',
  // Vehicles
  'car', 'truck', 'bus', 'van', 'taxi', 'bicycle', 'motorcycle', 'scooter', 'skateboard', 'train',
  'tram', 'subway', 'airplane', 'helicopter', 'rocket', 'boat', 'ship', 'submarine', 'canoe', 'kayak',
  'sailboat', 'tractor', 'bulldozer', 'crane', 'ambulance', 'firetruck', 'wheelbarrow', 'wagon', 'sled', 'jet',
  // Nature & weather
  'sun', 'moon', 'star', 'cloud', 'rain', 'snow', 'snowflake', 'lightning', 'rainbow', 'tornado',
  'wind', 'fog', 'fire', 'flame', 'mountain', 'volcano', 'hill', 'valley', 'cliff', 'cave',
  'river', 'lake', 'ocean', 'sea', 'beach', 'island', 'desert', 'forest', 'jungle', 'waterfall',
  'tree', 'bush', 'flower', 'rose', 'tulip', 'sunflower', 'daisy', 'cactus', 'grass', 'leaf',
  'mushroom', 'acorn', 'pinecone', 'seed', 'root', 'branch', 'log', 'rock', 'stone', 'sand',
  // Buildings & places
  'house', 'apartment', 'castle', 'palace', 'tower', 'bridge', 'church', 'temple', 'mosque', 'school',
  'hospital', 'library', 'museum', 'factory', 'barn', 'farm', 'lighthouse', 'windmill', 'tent', 'igloo',
  'skyscraper', 'stadium', 'theater', 'restaurant', 'store', 'bank', 'prison', 'fountain', 'statue', 'pyramid',
  // Sports & music
  'soccer', 'basketball', 'football', 'baseball', 'tennis', 'golf', 'bowling', 'boxing', 'skiing', 'surfing',
  'swimming', 'cycling', 'fishing', 'hockey', 'volleyball', 'dart', 'racket', 'bat', 'glove', 'net',
  'guitar', 'piano', 'violin', 'drum', 'trumpet', 'flute', 'saxophone', 'harp', 'accordion', 'tambourine',
  'microphone', 'headphones', 'speaker', 'whistle', 'bell', 'horn',
  // People & fantasy
  'king', 'queen', 'prince', 'princess', 'knight', 'wizard', 'witch', 'fairy', 'ghost', 'vampire',
  'zombie', 'monster', 'dragon', 'unicorn', 'mermaid', 'pirate', 'ninja', 'clown', 'angel', 'devil',
  'robot', 'alien', 'astronaut', 'superhero', 'cowboy', 'doctor', 'nurse', 'chef', 'farmer', 'police',
  'firefighter', 'teacher', 'artist', 'soldier', 'sailor', 'scientist', 'judge', 'baby', 'snowman', 'scarecrow',
  // Misc objects & symbols
  'heart', 'arrow', 'crown', 'diamond', 'gem', 'treasure', 'coin', 'money', 'gift', 'present',
  'bomb', 'sword', 'shield', 'gun', 'cannon', 'axe', 'spear', 'bow', 'trophy', 'medal',
  'ladder', 'swing', 'slide', 'seesaw', 'trampoline', 'wheel', 'gear', 'spring', 'button', 'zipper',
  'mailbox', 'fence', 'gate', 'well', 'bench', 'streetlight', 'trafficlight', 'sign', 'billboard', 'tombstone',
  'fan', 'heater', 'thermometer', 'scale', 'hourglass', 'piggybank', 'wallet', 'purse', 'backpack', 'suitcase',
  'umbrella', 'raincoat', 'lifejacket', 'parachute', 'sleeping bag', 'fishing rod', 'tent', 'campfire', 'marshmallow', 'lantern',
];

const LISTS: Record<Language, string[]> = {
  en: WORDS_EN,
};

export function getWords(language: Language): string[] {
  return LISTS[language] ?? WORDS_EN;
}

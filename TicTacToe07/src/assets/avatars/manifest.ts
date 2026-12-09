export interface PlannedAvatarAsset {
  id: string;
  label: string;
  artDirection: string;
  status: 'artwork-required';
}

// These are art briefs only. The current picker continues to use its six existing
// system emoji until original, licensed image assets are supplied.
export const PLANNED_AVATAR_ASSETS: readonly PlannedAvatarAsset[] = [
  {id: 'avatar-01', label: 'Comet', artDirection: 'A smiling teal comet mascot with a soft star trail.', status: 'artwork-required'},
  {id: 'avatar-02', label: 'Moss Fox', artDirection: 'A friendly orange fox wearing a tiny leaf scarf.', status: 'artwork-required'},
  {id: 'avatar-03', label: 'Moon Owl', artDirection: 'A round violet owl holding a crescent moon.', status: 'artwork-required'},
  {id: 'avatar-04', label: 'Pixel Bot', artDirection: 'A mint square robot with expressive pixel eyes.', status: 'artwork-required'},
  {id: 'avatar-05', label: 'Sun Cat', artDirection: 'A cheerful golden cat with a sun-shaped collar.', status: 'artwork-required'},
  {id: 'avatar-06', label: 'Cloud Pup', artDirection: 'A fluffy sky-blue puppy floating on a small cloud.', status: 'artwork-required'},
  {id: 'avatar-07', label: 'Berry Bear', artDirection: 'A small plum bear with a berry-shaped backpack.', status: 'artwork-required'},
  {id: 'avatar-08', label: 'Coral Axolotl', artDirection: 'A playful coral axolotl with tiny star freckles.', status: 'artwork-required'},
  {id: 'avatar-09', label: 'Tide Turtle', artDirection: 'A smiling seafoam turtle with a shell like a game board.', status: 'artwork-required'},
  {id: 'avatar-10', label: 'Fern Frog', artDirection: 'A lime-green frog wearing a little fern crown.', status: 'artwork-required'},
  {id: 'avatar-11', label: 'Jelly Glow', artDirection: 'A translucent lilac jellyfish with a gentle glow.', status: 'artwork-required'},
  {id: 'avatar-12', label: 'Orbit Raccoon', artDirection: 'A curious gray raccoon surrounded by tiny planets.', status: 'artwork-required'},
  {id: 'avatar-13', label: 'Cocoa Capybara', artDirection: 'A relaxed caramel capybara holding a warm cocoa mug.', status: 'artwork-required'},
  {id: 'avatar-14', label: 'Puddle Duck', artDirection: 'A bright yellow duck in a tiny raincoat.', status: 'artwork-required'},
  {id: 'avatar-15', label: 'Prism Moth', artDirection: 'A mint moth with rounded rainbow-pattern wings.', status: 'artwork-required'},
  {id: 'avatar-16', label: 'Acorn Squirrel', artDirection: 'A cinnamon squirrel holding an oversized acorn.', status: 'artwork-required'},
  {id: 'avatar-17', label: 'Frost Penguin', artDirection: 'A friendly navy penguin with a pale blue scarf.', status: 'artwork-required'},
  {id: 'avatar-18', label: 'Daisy Hedgehog', artDirection: 'A rosy hedgehog with a few small daisies in its quills.', status: 'artwork-required'},
  {id: 'avatar-19', label: 'Lantern Bat', artDirection: 'A soft purple bat carrying a tiny warm lantern.', status: 'artwork-required'},
  {id: 'avatar-20', label: 'Soda Slug', artDirection: 'A mint-green garden slug with a fizzy bubble trail.', status: 'artwork-required'},
  {id: 'avatar-21', label: 'Star Whale', artDirection: 'A small indigo whale with constellation spots.', status: 'artwork-required'},
  {id: 'avatar-22', label: 'Kite Lizard', artDirection: 'A bright green gecko with a kite-shaped tail.', status: 'artwork-required'},
  {id: 'avatar-23', label: 'Poppy Koala', artDirection: 'A gentle gray koala holding a red poppy flower.', status: 'artwork-required'},
  {id: 'avatar-24', label: 'Marble Dragon', artDirection: 'A tiny friendly turquoise dragon with rounded horns.', status: 'artwork-required'},
];

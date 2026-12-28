// Results recorded in the original notebook run, and the saved VGG16 summary.
export const EXAMPLES = [
  { id: "dogs", title: "Two dogs on a road", reference: "black dog and spotted dog are fighting", predicted: "black and white dog is playing in the grass", recorded: 0.7598 },
  { id: "ice", title: "Ice fishing", reference: "man drilling hole in the ice", predicted: "man in blue shirt is jumping on the air", recorded: 0.7598 },
  { id: "log", title: "Dog over a log", predicted: "black and white dog is running through the grass" },
  { id: "snow", title: "Dog in snow", predicted: "brown dog is running through the snow" },
  { id: "ski", title: "Skiers in a forest", predicted: "man in red jacket is riding the snowboard" },
  { id: "climb", title: "Climbing wall", predicted: "man in red shirt is climbing the rock" },
];
export const SCORED = [
  ...EXAMPLES.filter((e) => e.reference),
  { title: "Kayak", reference: "man and baby are in yellow kayak on water", predicted: "man in blue wetsuit is playing in the water", recorded: 0.7598 },
  { title: "Posing for a photo", reference: "man and woman pose for the camera while another man looks on", predicted: "man in black shirt and blue shirt is standing in the street", recorded: 0.7071 },
  { title: "Children in water", reference: "the children are playing in the water", predicted: "girl in blue shirt is playing on the beach", recorded: 0.7598 },
];
export const LOSS = { train: [5.3759, 4.5156, 4.1009, 3.83, 3.6239, 3.4465], val: [4.8776, 4.581, 4.4676, 4.4382, 4.4181, 4.4253] };
const conv = (name, size, ch, params) => ({ name, kind: "conv", size, ch, params });
const pool = (name, size, ch) => ({ name, kind: "pool", size, ch, params: 0 });
export const LAYERS = [
  { name: "input", kind: "input", size: 224, ch: 3, params: 0 },
  conv("block1_conv1", 224, 64, 1792), conv("block1_conv2", 224, 64, 36928), pool("block1_pool", 112, 64),
  conv("block2_conv1", 112, 128, 73856), conv("block2_conv2", 112, 128, 147584), pool("block2_pool", 56, 128),
  conv("block3_conv1", 56, 256, 295168), conv("block3_conv2", 56, 256, 590080), conv("block3_conv3", 56, 256, 590080), pool("block3_pool", 28, 256),
  conv("block4_conv1", 28, 512, 1180160), conv("block4_conv2", 28, 512, 2359808), conv("block4_conv3", 28, 512, 2359808), pool("block4_pool", 14, 512),
  conv("block5_conv1", 14, 512, 2359808), conv("block5_conv2", 14, 512, 2359808), conv("block5_conv3", 14, 512, 2359808), pool("block5_pool", 7, 512),
  { name: "fc1", kind: "dense", size: 1, ch: 4096, params: 102764544 },
  { name: "fc2", kind: "dense", size: 1, ch: 4096, params: 16781312 },
  { name: "predictions", kind: "dropped", size: 1, ch: 1000, params: 4097000 },
];
export const shapeOf = (l) => (l.size === 1 ? `${l.ch}` : `${l.size} × ${l.size} × ${l.ch}`);

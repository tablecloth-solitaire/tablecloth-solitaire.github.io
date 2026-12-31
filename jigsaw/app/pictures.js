// The pictures that come with the game: old photographs, all in the public domain. Where each one came from is in README.md.
const Pictures = {
  list: [
    { id: 'train', shape: 'wide', name: 'The locomotive', by: 'Andrew Joseph Russell, 1860s' },
    { id: 'cat', shape: 'tall', name: 'Cat in the sweet peas', by: 'Moss, about 1907. It’s an early color photo' },
    { id: 'dog', shape: 'square', name: 'The good dog', by: 'Rufus Anson, about 1855' },
    { id: 'hippo', shape: 'wide', name: 'Hippo at the zoo', by: 'Juan de Borbón, London, 1852' },
    { id: 'mountain', shape: 'tall', name: 'Yosemite', by: 'Carleton Watkins, about 1872' },
    { id: 'ship', shape: 'wide', name: 'In the harbor', by: 'Gustave Le Gray, France, 1856' },
    { id: 'fruit', shape: 'square', name: 'Bowl of fruit', by: 'Roger Fenton, 1860' },
    { id: 'beach', shape: 'wide', name: 'A day at the beach', by: 'Francis Bedford, Wales, 1860s' },
    { id: 'city', shape: 'square', name: 'Boston from a balloon', by: 'James Wallace Black, 1860' },
  ],
  src: (id) => 'pics/' + id + '.jpg',
  small: (id) => 'pics/' + id + '-small.jpg',
};

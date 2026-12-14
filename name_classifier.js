// Local zero-API-key NLP & heuristic real-name authenticity classifier
// Combines:
//  1. Expanded Spanish/Hispanic/Basque/Catalan/Galician/International first-name & surname lexicons
//  2. Troll, brand, food, object, meme, gaming, celebrity, fictional character & phonetic-pun detector
//  3. Character bigram phonotactic model (detects unnatural / invented words)
//  4. Fuzzy Levenshtein similarity against existing voters (blocks typo-cloned names)

const NAME_PARTICLES = new Set([
  'de', 'del', 'la', 'las', 'los', 'el', 'y', 'i', 'e', 'da', 'do', 'dos', 'das',
  'van', 'von', 'san', 'santa', 'mc', 'mac', 'al', 'ben', 'ibn', 'el-', 'abdel',
]);

// Common first names in Spanish schools (Spanish, Catalan, Basque, Galician, Canary, LatAm, Moroccan, Romanian, English)
const COMMON_FIRST_NAMES = new Set([
  // Male
  'aaron', 'abel', 'abraham', 'adam', 'aday', 'adrian', 'agoney', 'agustin', 'airam', 'aitor',
  'alain', 'alan', 'albert', 'alberto', 'aleix', 'alejandro', 'alex', 'alexander', 'alexandru',
  'alfonso', 'alfredo', 'ali', 'alonso', 'alvaro', 'amadeo', 'amador', 'amine', 'anas', 'ander',
  'andrei', 'andres', 'angel', 'anibal', 'antonio', 'anxo', 'ariel', 'armando', 'arnau', 'arturo',
  'asier', 'augusto', 'axel', 'ayoub', 'ayoze', 'baltasar', 'bautista', 'benat', 'benito',
  'benjamin', 'bernardo', 'biel', 'bilal', 'blas', 'borja', 'brais', 'brandon', 'brian', 'bruno',
  'bryan', 'camilo', 'carles', 'carlos', 'carmelo', 'cayetano', 'cesar', 'christian', 'christopher',
  'claudio', 'clemente', 'cristian', 'cristobal', 'damian', 'dan', 'daniel', 'dario', 'david',
  'denis', 'diego', 'domingo', 'dylan', 'edgar', 'eduard', 'eduardo', 'efren', 'ekaitz', 'elias',
  'eloy', 'emiliano', 'emilio', 'eneko', 'enrique', 'enzo', 'eric', 'erik', 'ernesto', 'esteban',
  'eugenio', 'ezequiel', 'fabian', 'fabio', 'facundo', 'federico', 'felipe', 'felix', 'fermin',
  'fernando', 'ferran', 'fidel', 'florin', 'fran', 'francisco', 'franco', 'gabriel', 'gael',
  'gaspar', 'genaro', 'gerard', 'gerardo', 'german', 'gilberto', 'gonzalo', 'gorka', 'gregorio',
  'guillem', 'guillermo', 'gustavo', 'hakim', 'hamza', 'hector', 'hernan', 'hilario', 'horacio',
  'hugo', 'iago', 'ibai', 'ibrahim', 'ignacio', 'iker', 'ilias', 'ilyas', 'imanol', 'inaki',
  'inigo', 'ion', 'ionut', 'isaac', 'isaias', 'isidro', 'ismael', 'israel', 'ivan', 'izan',
  'jacobo', 'jaime', 'jairo', 'jan', 'javier', 'jeremy', 'jeronimo', 'jesus', 'jhon', 'jhonatan',
  'joan', 'joaquin', 'joel', 'jon', 'jonas', 'jonathan', 'jonay', 'jordi', 'jorge', 'jose',
  'josep', 'josue', 'juan', 'juanjo', 'julen', 'julian', 'julio', 'justo', 'karim', 'kevin',
  'koldo', 'lautaro', 'lazaro', 'leandro', 'leo', 'leonardo', 'leopoldo', 'liam', 'lluis',
  'lorenzo', 'lucas', 'luciano', 'luis', 'maikel', 'malik', 'manu', 'manuel', 'marc', 'marcelino',
  'marcelo', 'marcial', 'marco', 'marcos', 'mariano', 'mario', 'marius', 'markel', 'marti',
  'martin', 'mateo', 'matias', 'mauricio', 'mauro', 'max', 'maxim', 'maximiliano', 'maximo',
  'melchor', 'michael', 'miguel', 'mihai', 'mikel', 'moises', 'mohamed', 'mohammed', 'nabil',
  'nacho', 'nahuel', 'narciso', 'nauzet', 'nestor', 'nicolas', 'nil', 'noah', 'noel', 'octavio',
  'oier', 'oliver', 'omar', 'oriol', 'orlando', 'oscar', 'oswaldo', 'pablo', 'paco', 'pascual',
  'patricio', 'pau', 'paul', 'pedro', 'pepe', 'pol', 'rafa', 'rafael', 'raimundo', 'ramiro',
  'ramon', 'raul', 'rayan', 'rayco', 'rene', 'renzo', 'ricardo', 'roberto', 'roc', 'rodolfo',
  'rodrigo', 'rogelio', 'roman', 'romeo', 'roque', 'ruben', 'ruperto', 'salim', 'salvador',
  'samir', 'samuel', 'sancho', 'santi', 'santiago', 'santos', 'saul', 'sebastian', 'sergi',
  'sergio', 'severo', 'simon', 'stefan', 'steven', 'tadeo', 'tariq', 'tarik', 'teodoro',
  'thiago', 'tiago', 'tomas', 'toni', 'tristan', 'ulises', 'unai', 'unax', 'uriel', 'valentin',
  'valentino', 'vicente', 'victor', 'vidal', 'vlad', 'walid', 'xavier', 'xabier', 'xavi', 'xoan',
  'yago', 'yassine', 'yeray', 'youssef', 'zaid', 'zacarías', 'zacarias',
  // Female
  'abril', 'ada', 'adela', 'adelaida', 'adriana', 'agatha', 'agueda', 'aina', 'ainara', 'ainhoa',
  'ainoa', 'aitana', 'alba', 'alejandra', 'alessandra', 'alexia', 'alicia', 'alma', 'almudena',
  'alondra', 'amalia', 'amanda', 'amaia', 'amaya', 'amelia', 'amina', 'amparo', 'ana', 'anabel',
  'anahi', 'anais', 'andrea', 'andreea', 'ane', 'angela', 'angeles', 'angelica', 'angelina',
  'anna', 'antia', 'antonia', 'araceli', 'arancha', 'arantxa', 'arantza', 'ariadna', 'ariana',
  'aroa', 'astrid', 'asuncion', 'aurora', 'aya', 'azahara', 'azucena', 'barbara', 'beatriz',
  'begona', 'belen', 'berta', 'bianca', 'blanca', 'brenda', 'brigida', 'camila', 'candela',
  'carina', 'carla', 'carlota', 'carmela', 'carmen', 'carolina', 'casandra', 'catalina', 'cayetana',
  'cecilia', 'celia', 'celeste', 'chloe', 'cintia', 'clara', 'claudia', 'cleopatra', 'cloe',
  'concepcion', 'concha', 'consuelo', 'coral', 'cristina', 'cynthia', 'dacil', 'dalia', 'dana',
  'daniela', 'danna', 'daria', 'debora', 'deborah', 'delfina', 'denisa', 'denise', 'desiree',
  'diana', 'dolores', 'dulce', 'edurne', 'elena', 'elisa', 'elisabet', 'elizabeth', 'elsa',
  'elvira', 'emilia', 'emma', 'encarna', 'encarnacion', 'erica', 'erika', 'esmeralda', 'esperanza',
  'estefania', 'estela', 'ester', 'esther', 'estrella', 'eugenia', 'eulalia', 'eva', 'evelyn',
  'fabiola', 'fatima', 'fayna', 'felisa', 'fernanda', 'fiona', 'flavia', 'flor', 'florencia',
  'francisca', 'frida', 'gabriela', 'gala', 'gema', 'gemma', 'genesis', 'georgina', 'gloria',
  'gracia', 'graciela', 'greta', 'guadalupe', 'hajar', 'hannah', 'helena', 'hilda', 'iballa',
  'idaira', 'idoia', 'imane', 'ines', 'ingrid', 'inma', 'inmaculada', 'ioana', 'irati', 'irene',
  'iria', 'iris', 'irma', 'isabel', 'isabela', 'isabella', 'isadora', 'itziar', 'ivana', 'ivonne',
  'izaro', 'jade', 'jana', 'janire', 'jennifer', 'jessica', 'jimena', 'joana', 'josefa', 'josefina',
  'juana', 'judit', 'judith', 'julia', 'juliana', 'julieta', 'june', 'karen', 'karina', 'karla',
  'katherine', 'katia', 'kelly', 'kenza', 'kiara', 'laia', 'lara', 'larisa', 'laura', 'leidy',
  'leila', 'leire', 'leyla', 'lia', 'lidia', 'liliana', 'lina', 'lisa', 'livia', 'lola', 'lorena',
  'lourdes', 'lucia', 'luciana', 'luisa', 'luna', 'luz', 'lydia', 'macarena', 'magdalena', 'maia',
  'maialen', 'maider', 'maite', 'malak', 'malena', 'manuela', 'mar', 'mara', 'marcela', 'marga',
  'margarita', 'maria', 'mariana', 'maribel', 'maricarmen', 'marina', 'marisa', 'marisol', 'marta',
  'martina', 'matilde', 'maya', 'melania', 'melanie', 'melisa', 'melissa', 'mercedes', 'meritxell',
  'mia', 'michaela', 'michelle', 'mihaela', 'milagros', 'milena', 'miren', 'mireia', 'mireya',
  'miriam', 'monica', 'montserrat', 'montse', 'nadia', 'nahia', 'nahiara', 'naia', 'naiara',
  'naira', 'natalia', 'natasha', 'nayara', 'nerea', 'nicole', 'nieves', 'nina', 'noa', 'noelia',
  'noemi', 'nora', 'norma', 'nour', 'nuria', 'olga', 'olivia', 'ona', 'paloma', 'pamela', 'paola',
  'patricia', 'paula', 'paulina', 'paz', 'penelope', 'pilar', 'priscila', 'purificacion', 'raluca',
  'raquel', 'rebeca', 'regina', 'remedios', 'renata', 'reyes', 'rita', 'rocio', 'romina', 'rosa',
  'rosalia', 'rosana', 'rosario', 'roxana', 'ruth', 'sabela', 'sabina', 'sabrina', 'salma',
  'salome', 'samanta', 'samantha', 'samira', 'sandra', 'sara', 'sarah', 'saray', 'selena', 'selene',
  'sheila', 'silvia', 'simona', 'sofia', 'sol', 'soledad', 'sonia', 'soraya', 'stefania', 'stella',
  'susana', 'tamara', 'tania', 'tatiana', 'telma', 'teodora', 'teresa', 'thais', 'triana', 'trinidad',
  'uxia', 'uxue', 'valentina', 'valeria', 'vanesa', 'vanessa', 'vega', 'vera', 'veronica', 'victoria',
  'violeta', 'virginia', 'viviana', 'wendy', 'xenia', 'xiana', 'ximena', 'yaiza', 'yasmin', 'yasmine',
  'yenifer', 'yesica', 'yolanda', 'yurena', 'zaida', 'zaira', 'zoe', 'zulema',
]);

// Very common surnames in Spain & LatAm + frequent international surnames in Spain
const COMMON_SURNAMES = new Set([
  'garcia', 'rodriguez', 'gonzalez', 'fernandez', 'lopez', 'martinez', 'sanchez', 'perez', 'gomez',
  'martin', 'jimenez', 'ruiz', 'hernandez', 'diaz', 'moreno', 'munoz', 'alvarez', 'romero', 'alonso',
  'gutierrez', 'navarro', 'torres', 'dominguez', 'vazquez', 'ramos', 'gil', 'ramirez', 'serrano',
  'blanco', 'molina', 'morales', 'suarez', 'ortega', 'delgado', 'castro', 'ortiz', 'rubio', 'marin',
  'sanz', 'nunez', 'iglesias', 'medina', 'garrido', 'cortes', 'castillo', 'santos', 'lozano',
  'guerrero', 'cano', 'prieto', 'mendez', 'cruz', 'calvo', 'gallego', 'vidal', 'leon', 'marquez',
  'herrera', 'pena', 'flores', 'cabrera', 'campos', 'vega', 'fuentes', 'carrasco', 'diez', 'caballero',
  'reyes', 'nieto', 'aguilar', 'pascual', 'santana', 'herrero', 'lorenzo', 'montero', 'hidalgo',
  'gimenez', 'ibanez', 'ferrer', 'duran', 'santiago', 'benitez', 'mora', 'vicente', 'vargas',
  'arias', 'carmona', 'crespo', 'roman', 'pastor', 'soto', 'saez', 'velasco', 'moya', 'soler',
  'parra', 'esteban', 'bravo', 'gallardo', 'rojas', 'pardo', 'merino', 'franco', 'espinosa', 'izquierdo',
  'lara', 'rivas', 'silva', 'rivera', 'casado', 'arroyo', 'redondo', 'camacho', 'rey', 'vera',
  'otero', 'luque', 'galan', 'montes', 'rios', 'sierra', 'segura', 'carrillo', 'marcos', 'marti',
  'soriano', 'mendoza', 'bernal', 'robles', 'vila', 'valero', 'palacios', 'exposito', 'benito',
  'andres', 'varela', 'pereira', 'macias', 'guerra', 'heredia', 'bueno', 'roldan', 'mateo', 'villar',
  'contreras', 'miranda', 'guillen', 'mateos', 'escudero', 'aguilera', 'casas', 'menendez', 'aparicio',
  'rivero', 'estevez', 'beltran', 'padilla', 'gracia', 'rico', 'calderon', 'abad', 'salas', 'jurado',
  'quintana', 'plaza', 'acosta', 'aranda', 'blazquez', 'roca', 'bermudez', 'salazar', 'guzman',
  'santamaria', 'miguel', 'manzano', 'costa', 'villanueva', 'rueda', 'serra', 'tomas', 'cuesta',
  'trujillo', 'pacheco', 'escobar', 'lago', 'galvez', 'hurtado', 'mesa', 'alcaraz', 'zamora', 'avila',
  'simón', 'simon', 'araujo', 'bautista', 'ponce', 'arenas', 'millán', 'millan', 'navas', 'lazaro',
  'valverde', 'ballesteros', 'cuenca', 'cordero', 'barrios', 'lujan', 'paredes', 'alcala', 'cardenas',
  'castano', 'pulido', 'estrada', 'chavez', 'corral', 'carvajal', 'morales', 'paredes', 'valencia',
  'salgado', 'toro', 'zapata', 'duarte', 'acevedo', 'montoya', 'mejia', 'velazquez', 'castaneda',
  'maldonado', 'tapia', 'valdez', 'barrera', 'pineda', 'olivares', 'campos', 'espinoza', 'figueroa',
  'cervantes', 'miranda', 'villalobos', 'villalobos', 'sandoval', 'quintero', 'penaloza', 'loaiza',
  'lanza', 'chamorro', 'puig', 'bosch', 'pons', 'mas', 'casals', 'valls', 'sola', 'font', 'roig',
  'catala', 'rovira', 'pla', 'prat', 'casanova', 'salvat', 'batlle', 'camps', 'ferre', 'torrents',
  'etxebarria', 'echevarria', 'aguirre', 'agirre', 'zubizarreta', 'iribarren', 'mendizabal', 'urriza',
  'alberdi', 'aramburu', 'arteta', 'barrenechea', 'bilbao', 'elosegui', 'garay', 'goikoetxea',
  'gomez', 'ibarra', 'irazabal', 'jauregui', 'larrañaga', 'larranaga', 'lizarazu', 'olaizola',
  'ortuzar', 'salaberria', 'ugarte', 'uribe', 'zabala', 'zabaleta', 'zulueta', 'popescu', 'ionescu',
  'popa', 'radu', 'dumitru', 'stan', 'stoica', 'gheorghe', 'matei', 'ciobanu', 'benali', 'el',
  'haddad', 'mansouri', 'bennani', 'tazi', 'alami', 'berrada', 'idrissi', 'amrani', 'chen', 'wang',
  'li', 'zhang', 'liu', 'yang', 'huang', 'zhao', 'wu', 'zhou', 'lin', 'xu', 'sun', 'ma', 'zhu',
  'smith', 'johnson', 'williams', 'brown', 'jones', 'miller', 'davis', 'wilson', 'taylor', 'thomas',
  'rossi', 'russo', 'ferrari', 'esposito', 'bianchi', 'romano', 'colombo', 'ricci', 'marino', 'greco',
  'silva', 'santos', 'ferreira', 'oliveira', 'costa', 'rodrigues', 'martins', 'jesus', 'sousa',
  'kowalski', 'nowak', 'wisniewski', 'wojcik', 'kowalczyk', 'kaminski', 'lewandowski', 'zielinski',
]);

// Clearly fake / troll / brand / food / object / meme / gaming / insult words (carefully excluding real Spanish surnames!)
const BLOCKED_WORDS = new Set([
  // Generic placeholders & trolling
  'anonimo', 'anonymous', 'prueba', 'test', 'testing', 'usuario', 'user', 'nadie', 'ninguno', 'ninguna',
  'fulano', 'fulanito', 'fulanita', 'mengano', 'menganito', 'zutano', 'zutanito', 'perengano',
  'fake', 'falso', 'falsa', 'mentira', 'troll', 'bot', 'admin', 'administrador', 'root', 'null', 'undefined',
  'desconocido', 'desconocida', 'incognito', 'secreto', 'secreta', 'nose', 'hola', 'adios', 'chau',
  'jaja', 'jajaja', 'jajajaja', 'jeje', 'jiji', 'xd', 'xdd', 'lol', 'lmao', 'lmfao', 'wtf', 'omg',
  'siuu', 'siuuu', 'skibidi', 'sigma', 'gyatt', 'bicho', 'crack', 'maquina', 'fiera', 'mastodonte',
  'amogus', 'amongus', 'sus', 'chad', 'gigachad', 'uwu', 'owo', 'bruh', 'bro', 'colega', 'pana',
  'wey', 'guey', 'chaval', 'pibe', 'noob', 'hacker', 'gamer', 'streamer', 'youtuber', 'tiktoker',
  'profe', 'profesor', 'profesora', 'director', 'directora', 'alumno', 'alumna', 'estudiante',
  // Insults & vulgarities
  'puto', 'puta', 'gilipollas', 'idiota', 'tonto', 'tonta', 'imbecil', 'cabron', 'mierda', 'polla',
  'cono', 'verga', 'pene', 'culo', 'tetas', 'zorra', 'subnormal', 'capullo', 'joder', 'hostia',
  'maricon', 'hijoputa', 'pendejo', 'boludo', 'pelotudo', 'chinga', 'vergas', 'mamada', 'pajero',
  'caca', 'pedo', 'pis', 'culo', 'moco', 'mocos', 'baboso', 'asqueroso', 'pringao', 'pringado',
  // Poll context words
  'examen', 'viernes', 'lunes', 'diciembre', 'voto', 'votante', 'encuesta', 'clase',
  'nombre', 'apellido', 'apellidos', 'ejemplo', 'tu', 'yo', 'mi', 'su', 'algo', 'alguien', 'persona',
  // Keyboard mash
  'asdf', 'asdfg', 'asdfgh', 'qwer', 'qwert', 'qwerty', 'zxcv', 'zxcvb', 'hjkl', 'uiop', 'fghj', 'wasd',
  'abc', 'abcd', 'abcde', 'xyz', 'aaa', 'bbb', 'ccc', 'xxx', 'zzz',
  // Snacks, brands, foods, drinks (non-surnames)
  'maxibom', 'maxibon', 'magnum', 'cornetto', 'frigo', 'frigopie', 'calippo', 'dracula', 'twister',
  'colacao', 'nesquik', 'nutella', 'nocilla', 'oreo', 'doritos', 'cheetos', 'pringles', 'ruffles',
  'lays', 'takis', 'chupachups', 'haribo', 'kitkat', 'kinder', 'phoskito', 'bollycao', 'donuts',
  'donut', 'croissant', 'magdalena', 'bizcocho', 'galleta', 'galletas', 'chocolate', 'caramelo',
  'chicle', 'churro', 'churros', 'croqueta', 'croquetas', 'tortilla', 'paella', 'kebab', 'durum',
  'pizza', 'hamburguesa', 'mcdonalds', 'burger', 'bocata', 'bocadillo', 'sandwich', 'macarrones',
  'espaguetis', 'espagueti', 'lentejas', 'garbanzos', 'albondiga', 'salchicha', 'chorizo', 'jamon',
  'queso', 'patata', 'patatas', 'lechuga', 'tomate', 'pepino', 'cebolla', 'zanahoria', 'brocoli',
  'espinaca', 'berenjena', 'calabacin', 'aguacate', 'platano', 'banana', 'sandia', 'fresa', 'kiwi',
  'cocacola', 'pepsi', 'fanta', 'sprite', 'aquarius', 'nestea', 'redbull', 'monster', 'cerveza',
  'vodka', 'whisky', 'ginebra', 'tequila', 'porro', 'marihuana', 'cocaina', 'heroina', 'tabaco',
  'helado', 'yogur', 'natillas', 'palomitas', 'nachos', 'burrito', 'sushi', 'ramen',
  // Fictional characters, games, cartoons
  'batman', 'superman', 'spiderman', 'ironman', 'hulk', 'thor', 'thanos', 'deadpool', 'joker',
  'goku', 'vegeta', 'gohan', 'piccolo', 'freezer', 'naruto', 'sasuke', 'luffy', 'zoro', 'pikachu',
  'charmander', 'bulbasaur', 'mewtwo', 'pokemon', 'digimon', 'shrek', 'fiona', 'esponja', 'calamardo',
  'doraemon', 'nobita', 'shinchan', 'creeper', 'enderman', 'herobrine', 'minecraft', 'fortnite',
  'roblox', 'valorant', 'brawlstars', 'clashroyale', 'fifa', 'play', 'playstation', 'xbox', 'nintendo',
  'willyrex', 'vegetta', 'rubius', 'auronplay', 'illojuan', 'thegrefg', 'djmariio', 'xokas', 'chokas',
  'mrbeast', 'pewdiepie', 'ibai', 'bizarrap', 'anuel', 'badbunny', 'quevedo', 'messi', 'ronaldo',
  'mbappe', 'haaland', 'vinicius', 'neymar', 'maradona', 'yamal', 'bellingham', 'hitler', 'stalin',
  'mussolini', 'putin', 'trump', 'biden', 'obama', 'elon', 'musk',
  // Common everyday objects (never Spanish surnames)
  'coche', 'moto', 'autobus', 'avion', 'barco', 'bicicleta', 'patinete', 'camion', 'tractor',
  'ordenador', 'portatil', 'movil', 'telefono', 'tablet', 'pantalla', 'teclado', 'auriculares',
  'cargador', 'enchufe', 'cable', 'bateria', 'wifi', 'router', 'impresora', 'altavoz', 'microfono',
  'mochila', 'estuche', 'lapiz', 'boligrafo', 'boli', 'rotulador', 'goma', 'sacapuntas', 'regla',
  'cuaderno', 'libreta', 'carpeta', 'pizarra', 'tiza', 'pupitre', 'silla', 'sillon', 'sofa', 'cama',
  'almohada', 'colchon', 'sabana', 'manta', 'armario', 'cajon', 'espejo', 'lampara', 'bombilla',
  'ventana', 'persiana', 'cortina', 'alfombra', 'nevera', 'frigorifico', 'congelador', 'microondas',
  'horno', 'lavadora', 'secadora', 'lavavajillas', 'tostadora', 'batidora', 'cafetera', 'sarten',
  'cacerola', 'cuchara', 'tenedor', 'cuchillo', 'plato', 'vaso', 'taza', 'botella', 'jarra',
  'retrete', 'inodoro', 'lavabo', 'ducha', 'banera', 'grifo', 'toalla', 'jabon', 'champu', 'cepillo',
  'calcetin', 'calcetines', 'zapato', 'zapatos', 'zapatilla', 'zapatillas', 'chancla', 'pantalon',
  'camiseta', 'sudadera', 'chaqueta', 'abrigo', 'bufanda', 'guante', 'gorra', 'sombrero',
  'calzoncillo', 'calzoncillos', 'braga', 'bragas', 'sujetador', 'pijama', 'banador', 'paraguas',
  'cartera', 'monedero', 'llavero', 'candado', 'martillo', 'destornillador', 'taladro', 'tornillo',
  'tuerca', 'alicate', 'tijeras', 'pegamento', 'celo', 'grapadora', 'calculadora', 'reloj', 'gafas',
  'dinosaurio', 'tiranosaurio', 'unicornio', 'dragon', 'tiburon', 'cocodrilo', 'hipopotamo',
  'elefante', 'jirafa', 'pinguino', 'canguro', 'murcielago', 'cucaracha', 'mosquito', 'hormiga',
  'arana', 'serpiente', 'tortuga', 'camaleon', 'hamster', 'cobaya', 'periquito',
]);

// Famous fake / pun / celebrity full phrases (normalized, also checked with spaces removed!)
const BLOCKED_PHRASES = new Set([
  'examen pablo', 'pablo examen', 'examen de pablo',
  'pepito grillo', 'pepito perez', 'perico palotes', 'perico de los palotes',
  'juan nadie', 'john doe', 'jane doe', 'tu madre', 'tu padre', 'tu vieja', 'tu hermana',
  'mi madre', 'mi padre', 'el bicho', 'el pepe', 'ete sech', 'no se', 'yo mismo', 'yo misma',
  'un alumno', 'una alumna', 'nombre apellido', 'nombre apellidos', 'mi nombre', 'tu nombre',
  'papa noel', 'santa claus', 'harry potter', 'lionel messi', 'cristiano ronaldo', 'elon musk',
  'donald trump', 'pedro sanchez', 'mariano rajoy', 'pablo iglesias', 'santiago abascal',
  'isabel diaz ayuso', 'pablo motos', 'ibai llanos', 'jordi wild', 'fernando alonso',
  'rafa nadal', 'rafael nadal', 'carlos alcaraz', 'lamine yamal', 'kylian mbappe', 'jude bellingham',
  'vinicius junior', 'pablo escobar', 'walter white', 'jesse pinkman', 'saul goodman',
  'homer simpson', 'homero simpson', 'bart simpson', 'peter griffin', 'bob esponja',
  'patricio estrella', 'pedro picapiedra', 'don quijote', 'sancho panza', 'tony stark',
  'peter parker', 'bruce wayne', 'darth vader', 'luke skywalker', 'john wick', 'james bond',
  'jack sparrow', 'michael jackson', 'taylor swift', 'justin bieber', 'billie eilish',
  'peppa pig', 'mia khalifa', 'lana rhoades', 'johnny sins', 'jordi enp',
  // Classic Spanish phonetic puns / albures
  'benito camelas', 'benito camelo', 'elba jinon', 'elba surero', 'elba lazo', 'elena nito',
  'armando bronca', 'armando bulla', 'armando paredes', 'dolores fuertes', 'dolores delano',
  'rosa melano', 'rosa meltrozo', 'ana lisa', 'ana lisa melano', 'elver galarga', 'elver gudo',
  'alan brito', 'aquiles bailo', 'aquiles brinco', 'aquiles castro', 'susana horia',
  'aitor tilla', 'aitor menta', 'kepa jamon', 'tomas turbado', 'esteban dido', 'esteban quito',
  'alma marcela', 'soila cerda', 'zoyla vaca', 'ines perado', 'jorge nitales', 'mario neta',
  'paco gerte', 'paco merlo', 'monica galindo', 'deborah testa', 'debora melo', 'debora dora',
  'elvis tek', 'elvis cocho', 'elsa pato', 'elsa pito', 'elsa capuntas', 'elba calao',
  'helen chufe', 'luz rojas', 'cindy nero', 'cindy entes', 'omar icon', 'oscar ajos',
  'luis tonto', 'aaron pier', 'ramon ster', 'lalo cura', 'alberto mate', 'zacarias flores',
]);

// Pre-compute space-stripped blocked phrases to catch split puns like "el ver galarga"
const BLOCKED_COMPACT_PHRASES = new Set(
  Array.from(BLOCKED_PHRASES).map((p) => p.replace(/[^a-z]/g, ''))
);

// Common realistic Spanish/European surname endings
const SURNAME_SUFFIX_RE =
  /(ez|az|oz|iz|es|os|as|ero|era|edo|eda|ado|ada|ano|ana|ino|ina|illo|illa|eno|ena|ejo|eja|al|el|ol|ar|or|er|an|en|on|in|aga|egui|eta|ola|berri|uri|egui|aga|zar|ski|ska|escu|ovic|ova|ini|elli|etti|son|sen|man|berg|baum|stein|wicz|chuk|yan|ian|idis|opoulos)$/;

// Suspicious synthetic/brand/gamer suffixes (excluding real endings like -on/-an/-en)
const SUSPICIOUS_SUFFIX_RE =
  /(bom|bon|tron|inator|gamer|craft|blox|tube|tok|gram|lol|exe|vip|god|boss|king|xd|yt|tv)$/;

// Impossible/unnatural letter sequences in real Spanish/European names
const UNNATURAL_CLUSTER_RE =
  /(q[^u]|[^aeiouy]{5}|[bcdfghjklmnpqrstvwxz]{4}(?<!nstr|rstr|bsch|tsch|szcz)|^[bcdfghjklmnpqrstvwxz]{3}(?!chr|sch|str|scr|spl|spr|thr)|[xzwk]{2}|[jvwq]$)/;

// Frequent Spanish/European name bigrams for phonotactic scoring
const GOOD_BIGRAMS = new Set([
  'an', 'ar', 'al', 'as', 'ad', 'am', 'ac', 'ag', 'at', 'ab', 'av', 'ay', 'az', 'ai', 'au',
  'en', 'er', 'es', 'el', 'ed', 'em', 'ec', 'eg', 'et', 'ev', 'ey', 'ez', 'ei', 'eu', 'ea',
  'in', 'ir', 'is', 'il', 'id', 'im', 'ic', 'ig', 'it', 'iv', 'iz', 'ia', 'ie', 'io', 'iu',
  'on', 'or', 'os', 'ol', 'od', 'om', 'oc', 'og', 'ot', 'ov', 'oy', 'oz', 'oi', 'ou', 'oa',
  'un', 'ur', 'us', 'ul', 'ud', 'um', 'uc', 'ug', 'ut', 'uv', 'uz', 'ua', 'ue', 'ui', 'uo',
  'na', 'ne', 'ni', 'no', 'nu', 'ra', 're', 'ri', 'ro', 'ru', 'la', 'le', 'li', 'lo', 'lu',
  'sa', 'se', 'si', 'so', 'su', 'ma', 'me', 'mi', 'mo', 'mu', 'da', 'de', 'di', 'do', 'du',
  'ca', 'ce', 'ci', 'co', 'cu', 'ta', 'te', 'ti', 'to', 'tu', 'pa', 'pe', 'pi', 'po', 'pu',
  'ba', 'be', 'bi', 'bo', 'bu', 'ga', 'ge', 'gi', 'go', 'gu', 'va', 've', 'vi', 'vo', 'vu',
  'fa', 'fe', 'fi', 'fo', 'fu', 'ja', 'je', 'ji', 'jo', 'ju', 'za', 'ze', 'zi', 'zo', 'zu',
  'ha', 'he', 'hi', 'ho', 'hu', 'ya', 'ye', 'yi', 'yo', 'yu', 'ka', 'ke', 'ki', 'ko', 'ku',
  'wa', 'we', 'wi', 'wo', 'xa', 'xe', 'xi', 'xo', 'qu', 'ch', 'll', 'rr', 'br', 'cr', 'dr',
  'fr', 'gr', 'pr', 'tr', 'bl', 'cl', 'fl', 'gl', 'pl', 'nd', 'nt', 'nc', 'ng', 'ns', 'nz',
  'rd', 'rt', 'rc', 'rg', 'rn', 'rm', 'rl', 'rs', 'rz', 'ld', 'lt', 'lc', 'lg', 'ln', 'lm',
  'ls', 'lz', 'st', 'sp', 'sc', 'sk', 'sm', 'sn', 'ct', 'pt', 'mp', 'mb', 'nf', 'nv', 'tx',
  'tz', 'sh', 'th', 'ph', 'ck', 'ss', 'nn', 'mm', 'tt', 'dd', 'gg', 'pp', 'ff', 'bb', 'cc',
]);

function normalizeText(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function hasVowel(word) {
  return /[aeiouáéíóúüàèìòùäëïöüy]/i.test(word);
}

function hasKeyboardMash(normalizedWord) {
  const patterns = [
    'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl',
    'qwer', 'wert', 'erty', 'rtyu', 'tyui', 'yuio', 'uiop',
    'zxcv', 'xcvb', 'cvbn', 'vbnm',
    'abcd', 'bcde', 'cdef', 'wxyz', 'qaz', 'wsx', 'edc',
  ];
  return patterns.some((p) => normalizedWord.includes(p));
}

function computeBigramScore(normalizedWord) {
  const clean = normalizedWord.replace(/[^a-z]/g, '');
  if (clean.length < 2) return 0;
  let good = 0;
  const total = clean.length - 1;
  for (let i = 0; i < total; i++) {
    if (GOOD_BIGRAMS.has(clean.slice(i, i + 2))) {
      good += 1;
    }
  }
  return good / total;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

// Check if a newly submitted name is suspiciously close to an existing voter's full name (typo-evasion)
function findFuzzyDuplicateVoter(normalizedName, existingVotes) {
  if (!Array.isArray(existingVotes) || existingVotes.length === 0) return null;
  const compactNew = normalizedName.replace(/\s+/g, '');
  for (const v of existingVotes) {
    if (!v.normalizedName) continue;
    if (v.normalizedName === normalizedName) {
      return { vote: v, distance: 0 };
    }
    const compactExisting = v.normalizedName.replace(/\s+/g, '');
    if (Math.abs(compactNew.length - compactExisting.length) > 2) continue;
    const dist = levenshtein(compactNew, compactExisting);
    // For full names >= 8 chars, distance 1 or 2 catches "Julio Loaizaa" / "Mario Lansa"
    const maxDist = compactNew.length >= 10 ? 2 : 1;
    if (dist <= maxDist) {
      return { vote: v, distance: dist };
    }
  }
  return null;
}

function scoreNameAuthenticity(substantiveWords, rawCleaned) {
  let score = 0;
  const reasons = [];

  const first = substantiveWords[0];
  const surnames = substantiveWords.slice(1);

  // 1. First name authenticity (up to +40)
  const firstKnown = COMMON_FIRST_NAMES.has(first);
  if (firstKnown) {
    score += 40;
  } else {
    const bg = computeBigramScore(first);
    if (bg >= 0.8 && first.length >= 3 && first.length <= 13 && !UNNATURAL_CLUSTER_RE.test(first)) {
      score += 22;
      reasons.push(`Nombre de pila poco común ("${first}")`);
    } else if (bg >= 0.65) {
      score += 10;
      reasons.push(`Nombre de pila inusual ("${first}")`);
    } else {
      score -= 10;
      reasons.push(`Nombre de pila no parece real ("${first}")`);
    }
  }

  // 2. Surname authenticity (up to +35)
  let bestSurnameScore = -20;
  for (const s of surnames) {
    let sScore = 0;
    if (COMMON_SURNAMES.has(s)) {
      sScore = 35;
    } else {
      const bg = computeBigramScore(s);
      if (SUSPICIOUS_SUFFIX_RE.test(s) && !COMMON_SURNAMES.has(s) && !COMMON_FIRST_NAMES.has(s)) {
        return {
          blocked: true,
          score: 5,
          error: `El apellido "${s}" no parece un apellido real. Escribe tu nombre y apellidos verdaderos.`,
          reasons: [`Terminación sospechosa en "${s}"`],
        };
      }
      if (UNNATURAL_CLUSTER_RE.test(s)) {
        return {
          blocked: true,
          score: 10,
          error: `"${s}" no parece un apellido real. Revísalo y escribe tu nombre completo.`,
          reasons: [`Secuencia de letras antinatural en "${s}"`],
        };
      }
      if (SURNAME_SUFFIX_RE.test(s) && bg >= 0.72) {
        sScore = 26;
      } else if (bg >= 0.78 && s.length >= 3 && s.length <= 15) {
        sScore = 20;
      } else if (bg >= 0.62) {
        sScore = 10;
        reasons.push(`Apellido poco común ("${s}")`);
      } else {
        sScore = -10;
        reasons.push(`Apellido con estructura extraña ("${s}")`);
      }
    }
    if (sScore > bestSurnameScore) bestSurnameScore = sScore;
  }
  score += bestSurnameScore;

  // 3. Overall phonotactics & vowel ratio (up to +25)
  const joined = substantiveWords.join('');
  const vowels = (joined.match(/[aeiouy]/g) || []).length;
  const vowelRatio = vowels / Math.max(1, joined.length);
  if (vowelRatio >= 0.30 && vowelRatio <= 0.65) {
    score += 15;
  } else if (vowelRatio >= 0.22 && vowelRatio <= 0.72) {
    score += 7;
  } else {
    score -= 12;
    reasons.push('Proporción de vocales/consonantes inusual');
  }

  const avgBigram =
    substantiveWords.reduce((acc, w) => acc + computeBigramScore(w), 0) / substantiveWords.length;
  if (avgBigram >= 0.80) {
    score += 10;
  } else if (avgBigram >= 0.68) {
    score += 5;
  } else {
    score -= 10;
    reasons.push('Combinación de letras poco natural');
  }

  // Penalty if someone used weird alternating caps like "JuLiO LoAiZa"
  if (/[a-z][A-Z][a-z]/.test(rawCleaned)) {
    score -= 12;
    reasons.push('Mayúsculas alternas inusuales');
  }

  // Clamp 0..100
  const finalScore = Math.max(0, Math.min(100, Math.round(score)));

  if (finalScore < 40) {
    return {
      blocked: true,
      score: finalScore,
      error: 'El filtro inteligente detectó que ese nombre no parece un nombre y apellidos reales. Por favor, escribe tu nombre verdadero.',
      reasons,
    };
  }

  return {
    blocked: false,
    score: finalScore,
    suspicious: finalScore < 65,
    reasons,
  };
}

function classifyName(rawName, { roster = null, toDisplayName } = {}) {
  if (typeof rawName !== 'string') {
    return { ok: false, error: 'Debes escribir tu nombre y apellidos reales.' };
  }

  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 5) {
    return { ok: false, error: 'Escribe tu nombre y al menos un apellido (mínimo 5 caracteres).' };
  }
  if (cleaned.length > 70) {
    return { ok: false, error: 'El nombre es demasiado largo (máximo 70 caracteres).' };
  }

  if (!/^[\p{L}\s'-]+$/u.test(cleaned)) {
    return {
      ok: false,
      error: 'El nombre solo puede contener letras y espacios (sin números, emojis ni símbolos).',
    };
  }

  const words = cleaned.split(' ').filter(Boolean);
  if (words.length < 2) {
    return {
      ok: false,
      error: 'Debes poner tu nombre y al menos un apellido real (ejemplo: Laura García).',
    };
  }
  if (words.length > 6) {
    return { ok: false, error: 'Introduce solo tu nombre y apellidos (máximo 6 palabras).' };
  }

  const normalizedFull = normalizeText(cleaned);
  const compactFull = normalizedFull.replace(/[^a-z]/g, '');

  // If official class roster is active, match strictly against it first
  if (roster) {
    const match = roster.find((r) => r.normalized === normalizedFull);
    if (!match) {
      return {
        ok: false,
        error: 'Tu nombre no coincide con la lista oficial de la clase. Escríbelo tal como aparece en lista.',
      };
    }
    return {
      ok: true,
      displayName: match.original,
      normalizedName: match.normalized,
      confidence: 100,
      suspicious: false,
      reasons: [],
    };
  }

  if (BLOCKED_PHRASES.has(normalizedFull) || BLOCKED_COMPACT_PHRASES.has(compactFull)) {
    return { ok: false, error: 'Ese nombre no parece real. Por favor, escribe tu nombre y apellidos verdaderos.' };
  }

  // Also check consecutive 2-word and 3-word windows for embedded puns/celebrities
  const normalizedWords = words.map((w) => normalizeText(w));
  for (let i = 0; i < normalizedWords.length - 1; i++) {
    const pair = `${normalizedWords[i]} ${normalizedWords[i + 1]}`;
    const pairCompact = `${normalizedWords[i]}${normalizedWords[i + 1]}`.replace(/[^a-z]/g, '');
    if (BLOCKED_PHRASES.has(pair) || BLOCKED_COMPACT_PHRASES.has(pairCompact)) {
      return { ok: false, error: 'Ese nombre no parece real. Por favor, escribe tu nombre y apellidos verdaderos.' };
    }
  }

  const substantiveWords = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const nw = normalizedWords[i];

    if (/^[-']|[-']$/.test(w) || /--/.test(w) || /''/.test(w)) {
      return { ok: false, error: 'Formato de nombre no válido. Revísalo y vuelve a intentarlo.' };
    }

    if (BLOCKED_WORDS.has(nw)) {
      return {
        ok: false,
        error: `La palabra "${w}" no parece un nombre real. Escribe tu nombre y apellidos reales.`,
      };
    }

    if (/(.)\1\1/.test(nw)) {
      return { ok: false, error: 'No se permiten letras repetidas sin sentido. Escribe tu nombre real.' };
    }

    if (hasKeyboardMash(nw)) {
      return { ok: false, error: 'El texto introducido no parece un nombre real. Escribe tu nombre y apellidos.' };
    }

    const isParticle = i > 0 && NAME_PARTICLES.has(nw);
    if (!isParticle) {
      if (nw.length < 2) {
        return {
          ok: false,
          error: 'No pongas iniciales sueltas: escribe tu nombre y apellido completos.',
        };
      }
      if (!hasVowel(w)) {
        return {
          ok: false,
          error: `"${w}" no parece un nombre o apellido real. Escribe tu nombre completo.`,
        };
      }
      if (nw.length >= 6 && new Set(nw.split('')).size <= 2) {
        return {
          ok: false,
          error: 'El nombre introducido no parece real. Escribe tu nombre y apellidos verdaderos.',
        };
      }
      substantiveWords.push(nw);
    }
  }

  if (substantiveWords.length < 2) {
    return {
      ok: false,
      error: 'Debes escribir tu nombre y al menos un apellido completo.',
    };
  }

  if (substantiveWords.length === 2 && substantiveWords[0] === substantiveWords[1]) {
    return {
      ok: false,
      error: 'Has repetido la misma palabra. Escribe tu nombre y tu apellido real.',
    };
  }

  // Run NLP authenticity scorer
  const auth = scoreNameAuthenticity(substantiveWords, cleaned);
  if (auth.blocked) {
    return {
      ok: false,
      error: auth.error,
    };
  }

  return {
    ok: true,
    displayName: typeof toDisplayName === 'function' ? toDisplayName(cleaned) : cleaned,
    normalizedName: normalizedFull,
    confidence: auth.score,
    suspicious: auth.suspicious,
    reasons: auth.reasons,
  };
}

module.exports = {
  NAME_PARTICLES,
  normalizeText,
  classifyName,
  findFuzzyDuplicateVoter,
};

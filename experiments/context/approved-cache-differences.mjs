/**
 * Approved exact changes to the immutable cached prompt prefix: upstream
 * 119fa444054a5d96c788a9faf8e7c33f7e927a41 (0.36.4) -> this fork.
 *
 * Each entry allows one component hash pair only. Any other prefix change,
 * including a wording or schema change inside an already-changed component,
 * still fails the cache gate. Keep this list narrow: add a reviewed exact pair
 * only for a deliberate change to the system prompt or tool definitions.
 *
 * The deltas are the fork's task-completion additions on top of upstream:
 * - System guidance (+310 text chars): code-task sequencing, declared task
 *   checks with verification-command evidence, and the integrate action.
 * - update_goal: wait depends_on, bounded polling, and suggested_action wording.
 * - set_goal_tasks / propose_goal_draft: task checks, code_change, isolated,
 *   legacy review_type and updated verification_contract wording.
 * - update_goal_task: integrate status, patch_path/commit_message and wording.
 *
 * Compared with the previous fork main b5ff421, all 408 scenarios also change
 * their prompt/tool blobs because this merge carries upstream's fixed tool
 * profile and prompt wording (goal_question -> goal_questionnaire, task tool
 * schemas and snapshot guidance) on top of those fork additions.
 */
export const APPROVED_IMMUTABLE_DELTAS = [
	{ component: "system", from: "26aab01cc3d0532fe1a8a39118d0cfb7fa49e912fab6e530d0a68827a77326dd", to: "88d1c1dd4dd7036933870dbedaedadae59a2c0c2dad746e8e8d53135e374ec33", reason: "fork task guidance in the system prefix" },
	{ component: "system", from: "b56bf187f7d46ef3d8be31b1e2e5045cd9d179be447ddff6f71a2a521eadcaca", to: "6b6df3df60c33ede19538f61b08d6105a72c3fcaa7f69b053a86ee7f88a70c7b", reason: "fork task guidance in the system prefix" },
	{ component: "system", from: "dd4a1d8543c727105f6482e09be2fd6abab4e89834914b4dd2c2f6e3ce5d066d", to: "b6ddaa10002a0532f43c175334389af2c5bc41df92bd0aa31786389f16351a1e", reason: "fork task guidance in the system prefix" },
	{ component: "systemMessages", from: "0f3fc2e5e4c90737fccd827e06a900fed679c49a87b1541accad17338c94186d", to: "e3df1098a78a30b89338821783c8f31310cb7b6d338fff66880811dd261d9722", reason: "fork task guidance in the system prefix" },
	{ component: "systemMessages", from: "afe97788252411d2ec0e87c8e93664953a515fc2417f95068081564701dbb1b9", to: "79c2ea2b876204f9b65335cb11c62bb41ad526770306c00a3bec8b3a79d967fb", reason: "fork task guidance in the system prefix" },
	{ component: "systemMessages", from: "f9dfc8ed0647112716433c49273e04a25699a242c920cc1ac21357deb9d08f69", to: "87641c036c04377f26a3452bb4c323df05b109198f6ffa4dc6489acff09a0452", reason: "fork task guidance in the system prefix" },
	{ component: "tools", from: "350cadee1d8c218895160b8188737652e968b32e3ff384021435149bf1f77e83", to: "121aeabcb10833998011b1900656c1a6837a00d82db0489440c22834061fa543", reason: "fork additions in update_goal, propose_goal_draft" },
	{ component: "tools", from: "713b09330d019ea087f354f083d579cd4340ad521315e470eadc3d839fab8ab5", to: "d2d8dcc1aae2f9ad232b25100dfa252d212651f52240efc3886edf31da24e096", reason: "fork additions in update_goal, propose_goal_draft" },
	{ component: "tools", from: "94b53b176a0476fdf412fed4f3e388f4ec463a480b5505ef02a942f63cf45c8a", to: "2de5c1b1b863028a628d2ee2e977b1c6f82758e3faf876cd2c5b69d1723e7df7", reason: "fork additions in update_goal, propose_goal_draft" },
	{ component: "tools", from: "a0e2bf4b31505ac5a51e4ccd645384b68bf33a5f6f0fb3de41469b6f3fcb73dc", to: "39a7d80b367afd93a22409dadd69a6a08b6f04ccf817a88911eb5c4dd3956142", reason: "fork additions in update_goal, propose_goal_draft" },
	{ component: "tools", from: "be06ae75906ab2a2a1dea2561cb43e2a8a56828428e7f028cfda9fc83638116c", to: "b9d2a5e98646f18cc07c1cee3e326c0da7f84dc8c18078c46fb6364ee1d1b5f0", reason: "fork additions in update_goal, propose_goal_draft" },
	{ component: "tools", from: "d3888a5a21a54b52cc2a13e5c6191f3a4dc394646d207cb2dd5eb0a93be2e609", to: "4736937becbfe93d03f41ee1e29ac5ee84073766365f026b7f1080f1bf76721b", reason: "fork additions in update_goal, propose_goal_draft" },
	{ component: "tools", from: "e9721efefe92b2d07b233bb5288862069d4afcfe759aea91ca1690a1f6a8df4a", to: "e85491507b669f4830058fd2d89ef25e5ec6b940b924055d4db32db21da717eb", reason: "fork additions in update_goal, propose_goal_draft" },
	{ component: "tools", from: "0721b48ca2f88c2486a29b2252ff1552ac71bd57ee8e21b2815e7fb7f6066c1b", to: "4368691515021ab1a4916d434e7fa79439b97c3e3399cafb06a2503ce784dc15", reason: "fork additions in update_goal, set_goal_tasks, update_goal_task, propose_goal_draft" },
	{ component: "tools", from: "31cce5b319db0a06f8cdc119edfd66a77a3fff059c6f2edc71fcfda4140ee99a", to: "4a3b70a2e3e1ad0a7ba2bca4e593ce75d0532d9e265e4ce5cfc75421a5670ca0", reason: "fork additions in update_goal, set_goal_tasks, update_goal_task, propose_goal_draft" },
	{ component: "tools", from: "43ae0464aec28352c3aba9f210b41c117a56aa26da7dd666bbf4c5eb2879aa1d", to: "43991298ff3077f28a3ddb9e41f16be3d6def70460510ab712cd074cad53b4e3", reason: "fork additions in update_goal, set_goal_tasks, update_goal_task, propose_goal_draft" },
	{ component: "tools", from: "7559e7fa84d2595f773da3036915331a1b6957c2b66b376c97635f418d45489e", to: "7b68f7b655a77e75a2ebe002c81ecfecd4600d560c495570c94051715a61e98d", reason: "fork additions in update_goal, set_goal_tasks, update_goal_task, propose_goal_draft" },
	{ component: "tools", from: "772c1d16f60a4912d8607eebd06e5ad4d5e5cf0a2da7a1f3940ce8cd2ce54dfc", to: "b21b7e3a97ad8effc50f3500e5dac2607d6665e5dc47a8e3e69b0cfafb62514c", reason: "fork additions in update_goal, set_goal_tasks, update_goal_task, propose_goal_draft" },
	{ component: "tools", from: "81578ff2a8edca25b2e3eb0656d98cbe10e9db730a4617cfca84fbed8295bd91", to: "0e2a91e8cf510c919a00aafb72af2d24575ca18e543825e641c9097eeda593e4", reason: "fork additions in update_goal, set_goal_tasks, update_goal_task, propose_goal_draft" },
	{ component: "tools", from: "ade7efa4abdf1c214f1b265f602176f7ac09ba2418d86d61af769be32b2beb5d", to: "3e63820a1d3a44dd7ae23b4392c55d68470e4f35880449cb4cab62741dc47c88", reason: "fork additions in update_goal, set_goal_tasks, update_goal_task, propose_goal_draft" },
];

/**
 * Approved goal-policy block replacements that add fork guidance to live
 * requests: /gx command names, immediate blocked/user-action rules, worker
 * worktree isolation and integrate, and paused/unfocused policy details.
 * They are exact block pairs so unapproved policy text growth still fails the
 * +200 byte split allowance.
 */
export const APPROVED_LIVE_BLOCK_DELTAS = [
	{ from: "16e8288aed02329e21e7350bd23b0a7f7d3de96aee8716b8c00d7e67da5136b8", to: "7d7ca24462d6cfaea6d80ff3aec21a0a0adbc3924b568802f5b2b4e7155054b9" },
	{ from: "200f2bab648913ce0317a5a1fd9d9c075f74a3f9fe1e52c35b8e105e1cb2c19b", to: "59c536fef0fcbfdd34afc5d809eb04b58c85515413fa6b6e103769aeeaeb55da" },
	{ from: "224a175dc342899dcc1bee879f2a5d7b92e42b2c1cf0f2bf852b3d8821160c74", to: "194dc91e38fa085b346c50cfa677a93fba527e1ddb38beacd1c80683fa6b9b4f" },
	{ from: "24c492ac41e4c693ebfae7f614ff614d433528de7989d63e6548d0027064caf5", to: "9bb128d37cf8018053565aee3e768dc4c3c92184d5c654e502780911e61fa828" },
	{ from: "258926b1f2eb71620ffe00ab8f755cfed6c5cf3d0df278168ceafc691b71285e", to: "f5044f08764bebe63ea4ee958e560c634d17de5931e9a8cde0b728642ec22a7b" },
	{ from: "2599b7f4d243da8e9f63bd8fe10238e83d8ef19b496c4e76dba7a21b9dba1083", to: "79be3f8c27db542616f3a4d77950ff7b3868d64d7888bb5958070cd53a7cce86" },
	{ from: "288c4fcd8750780d63eb72c5532dee239999048538ccb543aa6ab0567722fb29", to: "2452991f66bdb542fb72667d944add27432a529f3375ac21e06b5a1a4334bba9" },
	{ from: "313755d2dbb94a2d80cf190c22025da87d4cffc0b52bec48ca16bb4498a855b7", to: "1142430247a7ba30499b139eeda38c54b1821e22276cdde003a798c857e87420" },
	{ from: "3a8a81080be40ee283cf6c08bb3558ba5c24342b110919c9aa0a064cd5828cc8", to: "f1299b5714c28a82d72a334d749f084f9f729108294c303b21e7f91f1823a624" },
	{ from: "509937c562471922dacfdfd7bb92b19be0912d036deb9ab1123bd5c82661614b", to: "d50ffd643c8d379250a675791f553c82a99659c25e122caa152d567bb9a5d246" },
	{ from: "50e1a10b813d93579b62d32828204a1e0d26d9b884d488ac760f6824c8f7422a", to: "ed7929e024d2bd1ff167c5c21409b24dd5bf7a0948f9b2ef2c4869677e402760" },
	{ from: "5701fbf4adc50ce2685b44d689c206356255d09652b5bf8ed49410596b508d4f", to: "574094a7cda4a798ac487dd7e7b487c96d9e3f2591979643ffe073148f8e5a6e" },
	{ from: "5ac423c6a8ac3aeb1d87cc873387fabc6e193f22d93ba6a63a311ce637f5a995", to: "3f28bc819e15db7dae678a0d17e2b4582d8180a10c0ee353dbb553dd0ceabfcd" },
	{ from: "64d99ac1d204b26c76cccb85efde87fc31567b6c83f466aea19542afe703ad42", to: "5fac8b8d58626e40aec6f911425469b21aab0f34ba7e514a010e0bc38d7412bd" },
	{ from: "686167813e88f681900326c8004b45568faec28e1ad1deaef52ef57993a0d713", to: "1ad5c4a640523b6bcb7d07bbd68e2e9cfe303fd1a93a5ecfb3b2ab9d8b98bfcc" },
	{ from: "7273159fa251c9bd7b81d5e82cde945becff78ee491c2320dfa1d4313b5c9132", to: "46c29b75ab0ca35b51a538d7ca312ada24cf2b15ebd4de59361fec4d08750ffa" },
	{ from: "7425046f78d6723e86181cade24501914232533137a4965bc071d929ece0158c", to: "4add617f8032a93fa9616c2f9911dae2bd14818cd0601b187176f7f106dc908a" },
	{ from: "753d0911d7249b47e3a6baca2c2cb8e4548308729cd258a11d90beae9ce5af31", to: "c154e7384830b61598f510316ff324afd835bd9276622b52f014949a19ac83b0" },
	{ from: "773f8c477cdcb891dd22895196658ce8fc252f826e6a5f776d19b6a05c6b3e5e", to: "fa5a17f4023610fa09aaac80dbe761e6b32e306483a7e36205b3e0fb185e92e9" },
	{ from: "8d4ab14ba41734a9b7be747decc6014efb2adb6f55c1ea05459f71ce6df40844", to: "b73d1ae5338084ce8042486530d0dcd348cb0dade02ec88ca81e48bbe9efff28" },
	{ from: "8f2f1e874b32bc506d60b267e4506ad474a47c6d76ee2ca2734347fd299c3448", to: "f7af51cca13b1a3aa20a5ebc056f7f39d8393a5cc242d9dea53fae0207ccd0cd" },
	{ from: "9084ce62fdf7d131b92f203a2e895bd593f1afcb9035c4eed7a9b604e1ee3ae6", to: "343797783900e1dfd71b80f1826c2f760e777c8857a1e5f79529162c1de9d4f8" },
	{ from: "917a362b4d791486933df13d1f7f9512e1c93e00fff0aa2f73ba68eb17339c54", to: "d42ed373044edd01f982d5d2aa1ba6aec936dbc1d0138f3e691a62b9249304d4" },
	{ from: "91953c7b28487defcfcb726dbca33b4f649bf667505acc4e91028b1ce25ac38e", to: "c3a2af5302cf214bf0df8e0c23e5f7bbc11a7878fcc3ad598725daf67891c101" },
	{ from: "98bc3b7a8ddd4795b5ef427d93c795c719fc95ee9c4039577485bdfeb8d10076", to: "838e6dfd67f72df2914c83046a984e625d3ded4d2f26e8a60e8a8772132686fd" },
	{ from: "a3b55661c38764175a1fffbc98119018116a35a9cb2a90b2d6081a27547f1296", to: "6b2d1125ac876734bacde3bde3ed3d90cefa5e99f66fe100e6e5009dee77ca18" },
	{ from: "a6fee2ae14439266b93939e28306f972e6fbc983dc100c18f7af8711896a3037", to: "9ca95dcf9e075970cbc8b0e18997d9552e19d30228e6621a402991f5e934e8fc" },
	{ from: "ab76a8df83dbfbb2526c044220217053d1ed5bd80c01aca4de9bbed3320f27d9", to: "8a3b1d24adcd60dcce519a94d4f1276495ad639212f4df48c158d89d65ad7f5d" },
	{ from: "b4aa51e20c95127bb5a4181359e5bb3d80abc06a51444129292c7a6766afab56", to: "9ede79fbff75e1d9b33c1d4d01c9724c9af04f3543fa3c5667439e646e62caab" },
	{ from: "bc6278fdb56fc426b19d4485ca50ceb6f63d0568f0582366a494a168b7a28dce", to: "7e7b27acd7d1c6daf82b375f1ddc10c8d617325a062523ad552c46153f8e994c" },
	{ from: "c5835672b1cba01383c2c0ef4443a75ed733816499ff8fe02581daca4ad1c2dd", to: "7fafb2cf5e8f06221557ec674639ce92fe3a0b0d2e58dbb9de1f0f177a2299f0" },
	{ from: "c75fe52b8591028683495bc6ff7cf22c3514102490051c9f3a207eec8e1ae505", to: "597e2d07689dc69577d177175b8ea22796b5eaf72f78bf9bd12a579bafea72cd" },
	{ from: "d8d4041bf9697c332933912730bac68b71824421a1f52ca9e077fa10588d7db8", to: "acc7110a009edc7012ab57779b031bfc7d1422c71ef191f9da132d771fc630e4" },
	{ from: "df21532432a18501be710d67b7bd81636ad90858502ed20e485d25e8e3d39b43", to: "1b89dd2eb2873d6410d4f1566a20dd47ca121f105e932c348d3526a0f268f92c" },
	{ from: "ec14715dd77acfbdc4052c1d55d35c62f5ec7b68fdce411a535ff9c9f88beae7", to: "b2b5c1049b139fdb9c16a383dd423ecb4c4eec660f3167a8a718c8615813dd99" },
	{ from: "ededb60d27d18bc523171d45f5dc0e6490a93f7d39d528f626d425283df38a3d", to: "e82a48e6655f5ae2f4388646a91083d3f228c6d3d25119c0704d477ee22f7da6" },
];

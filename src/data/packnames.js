/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Texture names. Miniblox looks a pack's pictures up under its own names, and it renamed a few hundred of them
// (quartz is marble there). Packs for Minecraft 1.8 to 1.12 use the names from before 1.13 on top of that.
// "name in the pack>name in Miniblox", * is each of the colors or woods.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.packNames) return;

    const COLORS = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(' ');
    const WOODS = 'oak spruce birch jungle acacia dark_oak'.split(' ');
    const OLD = { light_gray: 'silver', dark_oak: 'big_oak' };

    const BLOCK = `
crafting_table_front>workbench_front crafting_table_side>workbench_side crafting_table_top>workbench_top
quartz_block_top>marble_block_top quartz_block_side>marble_block_side quartz_block_bottom>marble_block_bottom quartz_bricks>marble_bricks
chiseled_quartz_block>chiseled_marble_block chiseled_quartz_block_top>chiseled_marble_block_top quartz_pillar>marble_pillar quartz_pillar_top>marble_pillar_top
quartz_block_chiseled>chiseled_marble_block quartz_block_chiseled_top>chiseled_marble_block_top quartz_block_lines>marble_pillar quartz_block_lines_top>marble_pillar_top
nether_quartz_ore>hell_marble_ore quartz_ore>hell_marble_ore nether_gold_ore>hell_gold_ore netherrack>hellstone nether_portal>hell_portal portal>hell_portal
nether_bricks>hell_bricks nether_brick>hell_bricks red_nether_bricks>red_hell_bricks red_nether_brick>red_hell_bricks
cracked_nether_bricks>cracked_hell_bricks chiseled_nether_bricks>chiseled_hell_bricks nether_sprouts>hell_sprouts nether_wart_block>hell_fungus_block
nether_wart_stage0>hell_fungus_stage0 nether_wart_stage1>hell_fungus_stage1 nether_wart_stage2>hell_fungus_stage2
nether_wart_stage_0>hell_fungus_stage0 nether_wart_stage_1>hell_fungus_stage1 nether_wart_stage_2>hell_fungus_stage2
prismarine>aquastone prismarine_rough>aquastone prismarine_bricks>aquastone_bricks dark_prismarine>dark_aquastone prismarine_dark>dark_aquastone
netherite_block>meteorite_block light_gray_shulker_box>silver_shulker_box dispenser_front>dispenser_front_horizontal dropper_front>dropper_front_horizontal
piston_top>piston_top_normal smooth_stone_slab_side>stone_slab_side smooth_stone>stone_slab_top melon_stem>melon_stem_disconnected pumpkin_stem>pumpkin_stem_disconnected
short_grass>grass dirt_path_side>grass_path_side dirt_path_top>grass_path_top mycelium_side>muck_side mycelium_top>muck_top lever>lever_item shulker_top_silver>silver_shulker_box
dispenser_front_horizontal>dispenser_front dropper_front_horizontal>dropper_front piston_top_normal>piston_top
stone_slab_side>smooth_stone_slab_side stone_slab_top>smooth_stone melon_stem_connected>attached_melon_stem pumpkin_stem_connected>attached_pumpkin_stem
stone_granite>granite stone_granite_smooth>polished_granite stone_diorite>diorite stone_diorite_smooth>polished_diorite stone_andesite>andesite stone_andesite_smooth>polished_andesite
stonebrick>stone_bricks stonebrick_mossy>mossy_stone_bricks stonebrick_cracked>cracked_stone_bricks stonebrick_carved>chiseled_stone_bricks cobblestone_mossy>mossy_cobblestone
sandstone_normal>sandstone sandstone_carved>chiseled_sandstone sandstone_smooth>cut_sandstone
red_sandstone_normal>red_sandstone red_sandstone_carved>chiseled_red_sandstone red_sandstone_smooth>cut_red_sandstone
end_bricks>end_stone_bricks brick>bricks dirt_podzol_side>podzol_side dirt_podzol_top>podzol_top farmland_wet>farmland_moist farmland_dry>farmland
grass_side>grass_block_side grass_side_overlay>grass_block_side_overlay grass_side_snowed>grass_block_snow grass_top>grass_block_top tallgrass>grass deadbush>dead_bush
double_plant_grass_bottom>tall_grass_bottom double_plant_grass_top>tall_grass_top double_plant_fern_bottom>large_fern_bottom double_plant_fern_top>large_fern_top
double_plant_rose_bottom>rose_bush_bottom double_plant_rose_top>rose_bush_top double_plant_paeonia_bottom>peony_bottom double_plant_paeonia_top>peony_top
double_plant_syringa_bottom>lilac_bottom double_plant_syringa_top>lilac_top double_plant_sunflower_bottom>sunflower_bottom double_plant_sunflower_top>sunflower_top
double_plant_sunflower_front>sunflower_front double_plant_sunflower_back>sunflower_back
flower_dandelion>dandelion flower_rose>poppy flower_blue_orchid>blue_orchid flower_allium>allium flower_houstonia>azure_bluet flower_oxeye_daisy>oxeye_daisy
flower_tulip_red>red_tulip flower_tulip_orange>orange_tulip flower_tulip_white>white_tulip flower_tulip_pink>pink_tulip
mushroom_brown>brown_mushroom mushroom_red>red_mushroom mushroom_block_skin_brown>brown_mushroom_block mushroom_block_skin_red>red_mushroom_block mushroom_block_skin_stem>mushroom_stem
waterlily>lily_pad reeds>sugar_cane web>cobweb ice_packed>packed_ice sponge_wet>wet_sponge slime>slime_block mob_spawner>spawner noteblock>note_block hardened_clay>terracotta
torch_on>torch redstone_torch_on>redstone_torch rail_normal>rail rail_normal_turned>rail_corner rail_golden>powered_rail rail_golden_powered>powered_rail_on
rail_detector>detector_rail rail_detector_powered>detector_rail_on rail_activator>activator_rail rail_activator_powered>activator_rail_on
repeater_off>repeater comparator_off>comparator redstone_lamp_off>redstone_lamp furnace_front_off>furnace_front observer_back_lit>observer_back_on
pumpkin_face_off>carved_pumpkin pumpkin_face_on>jack_o_lantern anvil_base>anvil anvil_top_damaged_0>anvil_top anvil_top_damaged_1>chipped_anvil_top anvil_top_damaged_2>damaged_anvil_top
endframe_eye>end_portal_frame_eye endframe_side>end_portal_frame_side endframe_top>end_portal_frame_top fire_layer_0>fire_0 fire_layer_1>fire_1
trip_wire>tripwire trip_wire_source>tripwire_hook itemframe_background>item_frame trapdoor>oak_trapdoor
door_wood_lower>oak_door_bottom door_wood_upper>oak_door_top door_iron_lower>iron_door_bottom door_iron_upper>iron_door_top
door_dark_oak_lower>dark_oak_door_bottom door_dark_oak_upper>dark_oak_door_top sapling_roofed_oak>dark_oak_sapling
wool_colored_*>*_wool hardened_clay_stained_*>*_terracotta glass_*>*_stained_glass glass_pane_top_*>*_stained_glass_pane_top
concrete_*>*_concrete concrete_powder_*>*_concrete_powder glazed_terracotta_*>*_glazed_terracotta shulker_top_*>*_shulker_box
planks_*>*_planks log_*>*_log log_*_top>*_log_top leaves_*>*_leaves sapling_*>*_sapling door_*_lower>*_door_bottom door_*_upper>*_door_top`;

    const ITEM = `
quartz>marble nether_brick>hell_brick netherbrick>hell_brick nether_star>hell_star nether_wart>hell_fungus nether_sprouts>hell_sprouts
prismarine_crystals>aquastone_crystals prismarine_shard>aquastone_shard turtle_scute>scute ghast_tear>ghost_tear
netherite_axe>meteorite_axe netherite_boots>meteorite_boots netherite_chestplate>meteorite_chestplate netherite_helmet>meteorite_helmet netherite_hoe>meteorite_hoe
netherite_ingot>meteorite_ingot netherite_leggings>meteorite_leggings netherite_pickaxe>meteorite_pickaxe netherite_scrap>meteorite_scrap netherite_shovel>meteorite_shovel netherite_sword>meteorite_sword
brewing_stand>brewing_stand_item comparator>comparator_item repeater>repeater_item flower_pot>flower_pot_item chain>chain_item iron_chain>chain_item item_frame>item_frame_item
kelp>kelp_item lantern>lantern_item soul_lantern>soul_lantern_item sea_pickle>sea_pickle_item seagrass>seagrass_item sugar_cane>sugar_cane_item reeds>sugar_cane_item turtle_egg>turtle_egg_item
enchanted_book>book_enchanted book>book_normal writable_book>book_writable written_book>book_written oak_sign>sign sign>oak_sign wheat_seeds>seeds_wheat seeds_wheat>wheat_seeds
book_enchanted>enchanted_book book_writable>writable_book book_written>written_book bed>red_bed
apple_golden>golden_apple carrot_golden>golden_carrot melon>melon_slice melon_speckled>glistering_melon_slice potato_baked>baked_potato potato_poisonous>poisonous_potato
fish_cod_raw>cod fish_cod_cooked>cooked_cod fish_salmon_raw>salmon fish_salmon_cooked>cooked_salmon fish_clownfish_raw>tropical_fish fish_pufferfish_raw>pufferfish
beef_raw>beef beef_cooked>cooked_beef chicken_raw>chicken chicken_cooked>cooked_chicken mutton_raw>mutton mutton_cooked>cooked_mutton
porkchop_raw>porkchop porkchop_cooked>cooked_porkchop rabbit_raw>rabbit rabbit_cooked>cooked_rabbit
wood_sword>wooden_sword wood_pickaxe>wooden_pickaxe wood_axe>wooden_axe wood_shovel>wooden_shovel wood_hoe>wooden_hoe
gold_sword>golden_sword gold_pickaxe>golden_pickaxe gold_axe>golden_axe gold_shovel>golden_shovel gold_hoe>golden_hoe
gold_helmet>golden_helmet gold_chestplate>golden_chestplate gold_leggings>golden_leggings gold_boots>golden_boots gold_horse_armor>golden_horse_armor
bow_standby>bow fishing_rod_uncast>fishing_rod map_empty>map map_filled>filled_map wooden_armorstand>armor_stand boat>oak_boat totem>totem_of_undying
bucket_empty>bucket bucket_water>water_bucket bucket_lava>lava_bucket bucket_milk>milk_bucket
minecart_normal>minecart minecart_chest>chest_minecart minecart_furnace>furnace_minecart minecart_hopper>hopper_minecart minecart_tnt>tnt_minecart minecart_command_block>command_block_minecart
door_wood>oak_door door_iron>iron_door door_spruce>spruce_door door_birch>birch_door door_jungle>jungle_door door_acacia>acacia_door door_dark_oak>dark_oak_door
fireball>fire_charge fireworks>firework_rocket fireworks_charge>firework_star fireworks_charge_overlay>firework_star_overlay
potion_bottle_drinkable>potion potion_bottle_splash>splash_potion potion_bottle_lingering>lingering_potion
redstone_dust>redstone slimeball>slime_ball spider_eye_fermented>fermented_spider_eye chorus_fruit_popped>popped_chorus_fruit seeds_melon>melon_seeds seeds_pumpkin>pumpkin_seeds
dye_powder_black>ink_sac dye_powder_blue>lapis_lazuli dye_powder_brown>cocoa_beans dye_powder_white>bone_meal
dye_powder_green>green_dye dye_powder_red>red_dye dye_powder_yellow>yellow_dye dye_powder_silver>light_gray_dye dye_powder_gray>gray_dye dye_powder_light_blue>light_blue_dye
dye_powder_lime>lime_dye dye_powder_cyan>cyan_dye dye_powder_magenta>magenta_dye dye_powder_orange>orange_dye dye_powder_pink>pink_dye dye_powder_purple>purple_dye
record_11>music_disc_11 record_13>music_disc_13 record_blocks>music_disc_blocks record_cat>music_disc_cat record_chirp>music_disc_chirp record_far>music_disc_far
record_mall>music_disc_mall record_mellohi>music_disc_mellohi record_stal>music_disc_stal record_strad>music_disc_strad record_wait>music_disc_wait record_ward>music_disc_ward`;

    // crops counted with one more underscore
    const STAGES = { wheat: 8, carrots: 4, potatoes: 4, beetroots: 4, cocoa: 3 };

    // Miniblox name -> where it may sit in a pack, best guess first
    const from = new Map();
    const add = (folder, a, b) => { if (!from.has(b)) from.set(b, []); from.get(b).push(folder + a); };
    const read = (text, folder) => {
        for (const pair of text.trim().split(/\s+/)) {
            const [a, b] = pair.split('>');
            if (!a.includes('*')) { add(folder, a, b); continue; }
            for (const x of /planks|log|leaves|sapling|door/.test(a) ? WOODS : COLORS) add(folder, a.replace('*', OLD[x] || x), b.replace('*', x));
        }
    };
    read(BLOCK, 'block/'); read(ITEM, 'item/'); read('sign>signs/oak enderdragon/dragon_fireball>dragon_fireball', 'entity/');
    for (const [k, n] of Object.entries(STAGES)) for (let i = 0; i < n; i++) add('block/', `${k}_stage_${i}`, `${k}_stage${i}`);

    Y.packNames = {
        from,
        // mobs and boats that moved
        entity: {
            'entity/snowman': 'entity/snow_golem', 'entity/boat/boat_oak': 'entity/boat/oak', 'entity/boat/boat_spruce': 'entity/boat/spruce', 'entity/boat/boat_birch': 'entity/boat/birch',
            'entity/boat/boat_jungle': 'entity/boat/jungle', 'entity/boat/boat_acacia': 'entity/boat/acacia', 'entity/boat/boat_darkoak': 'entity/boat/dark_oak', 'entity/bed/silver': 'entity/bed/light_gray'
        },
        // Gray in every pack, the game colors them in. Miniblox drew its own nearly white, so other packs come out dark.
        tinted: new Set([...'grass_block_top grass_block_side_overlay grass fern tall_grass_top tall_grass_bottom large_fern_top large_fern_bottom vine lily_pad'.split(' '), ...WOODS.map(w => w + '_leaves')])
    };
})();

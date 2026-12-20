// The same number identifies a waist-up portrait and its square avatar.
export const COUNTER_TRAINER_IDS = Array.from({length:106},(_,index)=>'guest-'+String(index+1).padStart(3,'0'))

// Fixed visitors and workshop staff still use the original full-body artwork.
export const NPC_TRAINER_IDS = [
  'cynthia', 'scientist', 'larry', 'juniper', 'fennel', 'blanche', 'lana',
  'owner', 'rowan', 'cheren', 'baker', 'marnie', 'anabel', 'lillie',
  'silver', 'calem', 'mai', 'winona', 'anthe', 'maid', 'gentleman',
  'karen', 'mina', 'cyllene', 'mrstone', 'faba', 'cheryl', 'cyrus',
  'lusamine', 'gwynn', 'briar', 'butler', 'darach', 'salvatore',
  'charm', 'sonia', 'bill', 'elm', 'burnet', 'grusha',
] as const

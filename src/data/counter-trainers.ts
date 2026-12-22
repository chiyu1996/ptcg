import { BIDDER_NAMES } from './auction-bidders'

// The same number identifies a waist-up portrait and its square avatar.
export const COUNTER_TRAINER_IDS = Array.from({length:106},(_,index)=>'guest-'+String(index+1).padStart(3,'0'))

// Keys are stable visitor IDs shared by every appearance of the character.
export const NPC_PORTRAITS = new Map(Object.entries({
  'resident-landlord-zhou':'zhou', 'official-supplier':'manager-lin',
  'peer-季姐':'ji', 'peer-阿宽':'kuan', 'peer-老秦':'qin',
  'peer-阿桃':'tao', 'peer-顾老板':'gu', 'peer-林哥':'lin',
  'workshop-repair-normal':'repair-normal', 'workshop-repair-pro':'repair-pro', 'workshop-repair-master':'repair-master',
  'workshop-forge-normal':'forge-normal', 'workshop-forge-pro':'forge-pro', 'workshop-forge-master':'forge-master',
  'staff-room-grading-attendant':'grading', 'warehouse-auctioneer':'auctioneer',
}))

// The first six guest portraits predate the 100-person bidder pool.
export const BIDDER_PORTRAITS = new Map(BIDDER_NAMES.map((name,index)=>['auction-rival-'+name, COUNTER_TRAINER_IDS[index+6]]))

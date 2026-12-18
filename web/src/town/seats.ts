// Local cushion surface and sitting direction, before rotating the furniture.
export type Seat={height:number;z:number;x?:number;yaw?:number}
export const seats:Record<string,Seat>={
 chair:{height:.625,z:.24},sofa:{height:.625,z:.24},
 bench:{height:.74,z:.06},stool:{height:.744,z:.09},ottoman:{height:.55,z:.08},
 sleigh:{height:.49,x:.16,z:0,yaw:Math.PI/2},bed:{height:.96,z:1.19},rug:{height:.092,z:0}
}

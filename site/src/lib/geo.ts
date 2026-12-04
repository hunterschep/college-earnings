// Albers equal-area projection for the lower 48 states (parallels 29.5 and 45.5,
// centered on 96W), framed to a 1000-unit-wide box. Shared by the server-rendered
// basemap and the college map island so dots and borders line up exactly.

const RAD = Math.PI / 180;
const [P1, P2, LAT0, LON0] = [29.5 * RAD, 45.5 * RAD, 37.5 * RAD, -96 * RAD];
const N = (Math.sin(P1) + Math.sin(P2)) / 2;
const C = Math.cos(P1) ** 2 + 2 * N * Math.sin(P1);
const RHO0 = Math.sqrt(C - 2 * N * Math.sin(LAT0)) / N;

// The lower 48's projected bounds, measured from the us-atlas state outlines.
const X0 = -0.36888;
const Y1 = 0.24581;
const K = 1385.05;

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 633;

/** Position of a longitude and latitude in the 1000 by 633 map frame. */
export function project(lon: number, lat: number): [number, number] {
  const rho = Math.sqrt(C - 2 * N * Math.sin(lat * RAD)) / N;
  const theta = N * (lon * RAD - LON0);
  return [(rho * Math.sin(theta) - X0) * K, (Y1 - (RHO0 - rho * Math.cos(theta))) * K];
}

export const inLower48 = (lon: number, lat: number) => lon > -125 && lon < -66 && lat > 24 && lat < 50;

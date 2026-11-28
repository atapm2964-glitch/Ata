export type Model = {
  unit: string;
  assumptions: string[];
  inputs: Record<string, { min: number; max: number; exclusiveMin?: boolean; unit: string }>;
  calculate: (v: Record<string, number>) => number;
};
const positive = (unit: string) => ({ min: 0, max: 1e12, exclusiveMin: true, unit });
const signed = (unit: string) => ({ min: -1e12, max: 1e12, unit });
const nonnegative = (unit: string) => ({ min: 0, max: 1e12, unit });
export const models = {
  density: {
    unit: 'kg/m^3', assumptions: ['Uniform mean density; SI inputs.'],
    inputs: { mass: nonnegative('kg'), volume: positive('m^3') },
    calculate: v => v.mass! / v.volume!,
  },
  pressure: {
    unit: 'Pa', assumptions: ['Uniform normal force over area.'],
    inputs: { force: nonnegative('N'), area: positive('m^2') },
    calculate: v => v.force! / v.area!,
  },
  kineticEnergy: {
    unit: 'J', assumptions: ['Nonrelativistic translational kinetic energy.'],
    inputs: { mass: nonnegative('kg'), speed: nonnegative('m/s') },
    calculate: v => 0.5 * v.mass! * v.speed! ** 2,
  },
  heat: {
    unit: 'J', assumptions: ['Constant specific heat; no phase change; signed temperature difference.'],
    inputs: { mass: nonnegative('kg'), specificHeat: positive('J/(kg*K)'), deltaTemperature: signed('K') },
    calculate: v => v.mass! * v.specificHeat! * v.deltaTemperature!,
  },
  ohmsLaw: {
    unit: 'A', assumptions: ['Ohmic element; positive constant resistance; signed voltage.'],
    inputs: { voltage: signed('V'), resistance: positive('ohm') },
    calculate: v => v.voltage! / v.resistance!,
  },
  displacement: {
    unit: 'm', assumptions: ['One dimension; constant acceleration.'],
    inputs: { initialVelocity: signed('m/s'), acceleration: signed('m/s^2'), time: nonnegative('s') },
    calculate: v => v.initialVelocity! * v.time! + 0.5 * v.acceleration! * v.time! ** 2,
  },
  waveSpeed: {
    unit: 'm/s', assumptions: ['Phase speed equals frequency times wavelength.'],
    inputs: { frequency: nonnegative('Hz'), wavelength: positive('m') },
    calculate: v => v.frequency! * v.wavelength!,
  },
  halfLife: {
    unit: 'count', assumptions: ['Expected population, not a deterministic integer count; constant decay rate.'],
    inputs: { initialPopulation: nonnegative('count'), time: nonnegative('s'), halfLife: positive('s') },
    calculate: v => v.initialPopulation! * 2 ** (-v.time! / v.halfLife!),
  },
} satisfies Record<string, Model>;

export type ModelName = keyof typeof models;
export function compute(model: Model, inputs: Record<string, number>) {
  const keys = Object.keys(model.inputs);
  if (Object.keys(inputs).length !== keys.length || keys.some(k => !Object.hasOwn(inputs, k))) {
    throw new RangeError('Exactly the documented SI inputs are required');
  }
  for (const [key, constraint] of Object.entries(model.inputs)) {
    const n = inputs[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n > constraint.max ||
        n < constraint.min || (constraint.exclusiveMin && n === constraint.min)) {
      throw new RangeError('Input outside documented finite range');
    }
  }
  const value = model.calculate(inputs);
  if (!Number.isFinite(value)) throw new RangeError('Non-finite result');
  return { value, unit: model.unit, assumptions: model.assumptions };
}

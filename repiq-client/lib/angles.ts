export function calculateAngle(a: [number, number], b: [number, number], c: [number, number]): number {
  const radians = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(a[1] - b[1], a[0] - b[0]);
  let angle = Math.abs(radians * 180 / Math.PI);
  if (angle > 180) {
    angle = 360 - angle;
  }
  return angle;
}

export function computeAngles(
  landmarks: Array<{x: number, y: number}>, 
  exercise: string
): { primary: number, secondary: number } {
  if (exercise === 'squat') {
    // Knee angles (hip-knee-ankle)
    const leftKnee = calculateAngle(
      [landmarks[23].x, landmarks[23].y], // left hip
      [landmarks[25].x, landmarks[25].y], // left knee
      [landmarks[27].x, landmarks[27].y]  // left ankle
    );
    const rightKnee = calculateAngle(
      [landmarks[24].x, landmarks[24].y], // right hip
      [landmarks[26].x, landmarks[26].y], // right knee
      [landmarks[28].x, landmarks[28].y]  // right ankle
    );
    const primary = (leftKnee + rightKnee) / 2;
    
    // Back angles (shoulder-hip-knee)
    const leftBack = calculateAngle(
      [landmarks[11].x, landmarks[11].y], // left shoulder
      [landmarks[23].x, landmarks[23].y], // left hip
      [landmarks[25].x, landmarks[25].y]  // left knee
    );
    const rightBack = calculateAngle(
      [landmarks[12].x, landmarks[12].y], // right shoulder
      [landmarks[24].x, landmarks[24].y], // right hip
      [landmarks[26].x, landmarks[26].y]  // right knee
    );
    const secondary = (leftBack + rightBack) / 2;
    
    return { primary, secondary };
  } else { // pushup
    // Elbow angles (shoulder-elbow-wrist)
    const leftElbow = calculateAngle(
      [landmarks[11].x, landmarks[11].y], // left shoulder
      [landmarks[13].x, landmarks[13].y], // left elbow
      [landmarks[15].x, landmarks[15].y]  // left wrist
    );
    const rightElbow = calculateAngle(
      [landmarks[12].x, landmarks[12].y], // right shoulder
      [landmarks[14].x, landmarks[14].y], // right elbow
      [landmarks[16].x, landmarks[16].y]  // right wrist
    );
    const primary = (leftElbow + rightElbow) / 2;
    
    // Back angles (shoulder-hip-wrist)
    const leftBack = calculateAngle(
      [landmarks[11].x, landmarks[11].y], // left shoulder
      [landmarks[23].x, landmarks[23].y], // left hip
      [landmarks[15].x, landmarks[15].y]  // left wrist
    );
    const rightBack = calculateAngle(
      [landmarks[12].x, landmarks[12].y], // right shoulder
      [landmarks[24].x, landmarks[24].y], // right hip
      [landmarks[16].x, landmarks[16].y]  // right wrist
    );
    const secondary = (leftBack + rightBack) / 2;
    
    return { primary, secondary };
  }
}

export function computeFeatures(buffer: Array<{primary: number, secondary: number}>): number[] {
  const primaryValues = buffer.map(f => f.primary);
  const secondaryValues = buffer.map(f => f.secondary);
  
  const primaryMin = Math.min(...primaryValues);
  const primaryMax = Math.max(...primaryValues);
  const primaryRange = primaryMax - primaryMin;
  const primaryMean = primaryValues.reduce((sum, val) => sum + val, 0) / primaryValues.length;
  
  const secondaryMin = Math.min(...secondaryValues);
  const secondaryMax = Math.max(...secondaryValues);
  const secondaryRange = secondaryMax - secondaryMin;
  const secondaryMean = secondaryValues.reduce((sum, val) => sum + val, 0) / secondaryValues.length;
  
  const bottomIdx = primaryValues.indexOf(primaryMin);
  const secondaryAtBottom = secondaryValues[bottomIdx];
  
  const backPrimaryRatio = secondaryRange / (primaryRange + 0.000001);
  
  return [
    primaryMin,
    primaryRange, 
    primaryMean,
    secondaryMin,
    secondaryRange,
    secondaryMean,
    secondaryAtBottom,
    backPrimaryRatio
  ];
}
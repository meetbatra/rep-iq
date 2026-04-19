export class RepDetector {
  private threshold: number;
  private inRep: boolean = false;
  private buffer: Array<{primary: number, secondary: number}> = [];
  public repCount: number = 0;

  constructor(exercise: string) {
    this.threshold = exercise === 'squat' ? 160 : 155;
  }

  processFrame(primary: number, secondary: number): 
    { repCompleted: boolean, buffer: Array<{primary: number, secondary: number}> } | null {
    
    if (!this.inRep && primary < this.threshold) {
      this.inRep = true;
      this.buffer = [{ primary, secondary }];
      return null;
    }
    
    if (this.inRep) {
      this.buffer.push({ primary, secondary });
      
      if (primary >= this.threshold) {
        this.inRep = false;
        
        if (this.buffer.length >= 10) {
          this.repCount++;
          const completedBuffer = [...this.buffer];
          this.buffer = [];
          return { repCompleted: true, buffer: completedBuffer };
        } else {
          this.buffer = [];
          return null;
        }
      }
    }
    
    return null;
  }

  reset(): void {
    this.inRep = false;
    this.buffer = [];
    this.repCount = 0;
  }
}
import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircleIcon } from "lucide-react";
import type { ColumnMapping as ColumnMappingType } from "@/types";
import { toast } from "sonner";

interface ColumnMappingProps {
  columns: string[];
  onMappingComplete: (mapping: ColumnMappingType[], data: string) => void;
  rawData: string;
  onCancel: () => void;
}

const ColumnMapping: React.FC<ColumnMappingProps> = ({ columns, onMappingComplete, rawData, onCancel }) => {
  const [mappings, setMappings] = useState<ColumnMappingType[]>([]);
  const [error, setError] = useState<string | null>(null);

  const requiredTargets = ['case_id', 'activity', 'timestamp'];
  
  useEffect(() => {
    // Initialize mappings with best guesses
    const initialMappings = columns.map(col => {
      const lowerCol = col.toLowerCase();
      
      // Try to guess the type of column based on name
      let target: ColumnMappingType['target'] = 'other';
      
      if (lowerCol.includes('case') || lowerCol === 'caseid' || lowerCol === 'case_id') {
        target = 'case_id';
      } else if (lowerCol.includes('activity') || lowerCol === 'event' || lowerCol === 'task') {
        target = 'activity';
      } else if (lowerCol.includes('time') || lowerCol.includes('date') || lowerCol === 'timestamp') {
        target = 'timestamp';
      } else if (lowerCol.includes('resource') || lowerCol.includes('person') || lowerCol.includes('user')) {
        target = 'resource';
      } else if (lowerCol.includes('cost') || lowerCol.includes('price') || lowerCol.includes('value')) {
        target = 'cost';
      }
      
      return {
        source: col,
        target,
        label: target === 'other' ? col : undefined
      };
    });
    
    setMappings(initialMappings);
  }, [columns]);
  
  const handleTargetChange = (source: string, target: ColumnMappingType['target']) => {
    setMappings(prevMappings => 
      prevMappings.map(mapping => 
        mapping.source === source 
          ? { ...mapping, target, label: target === 'other' ? mapping.source : undefined } 
          : mapping
      )
    );
  };
  
  const handleLabelChange = (source: string, label: string) => {
    setMappings(prevMappings => 
      prevMappings.map(mapping => 
        mapping.source === source ? { ...mapping, label } : mapping
      )
    );
  };
  
  const validateMappings = () => {
    // Check if all required targets are mapped
    const mappedTargets = mappings.map(m => m.target);
    const missingTargets = requiredTargets.filter(target => !mappedTargets.includes(target as any));
    
    if (missingTargets.length > 0) {
      setError(`Missing required column mappings: ${missingTargets.join(', ')}`);
      return false;
    }
    
    // Check if any target is mapped more than once
    const targetCounts: Record<string, number> = {};
    mappings.forEach(m => {
      targetCounts[m.target] = (targetCounts[m.target] || 0) + 1;
    });
    
    const duplicateTargets = Object.entries(targetCounts)
      .filter(([target, count]) => requiredTargets.includes(target) && count > 1)
      .map(([target]) => target);
    
    if (duplicateTargets.length > 0) {
      setError(`Duplicate mappings for: ${duplicateTargets.join(', ')}`);
      return false;
    }
    
    setError(null);
    return true;
  };
  
  const handleSubmit = () => {
    if (!validateMappings()) {
      toast.error("Please fix the mapping errors");
      return;
    }
    
    onMappingComplete(mappings, rawData);
  };
  
  return (
    <Card className="w-full max-w-4xl mx-auto">
      <CardHeader>
        <CardTitle>Map Columns</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4 font-medium text-sm text-muted-foreground">
            <div>Source Column</div>
            <div>Map To</div>
            <div>Custom Label (if other)</div>
          </div>
          
          {mappings.map((mapping, index) => (
            <div key={mapping.source} className="grid grid-cols-3 gap-4 items-center">
              <div className="font-medium">{mapping.source}</div>
              <Select 
                value={mapping.target} 
                onValueChange={(value) => handleTargetChange(mapping.source, value as ColumnMappingType['target'])}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select mapping" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="case_id">Case ID</SelectItem>
                  <SelectItem value="activity">Activity</SelectItem>
                  <SelectItem value="timestamp">Timestamp</SelectItem>
                  <SelectItem value="resource">Resource</SelectItem>
                  <SelectItem value="cost">Cost/Financial</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              
              {mapping.target === 'other' && (
                <div>
                  <Label htmlFor={`label-${index}`} className="sr-only">Custom Label</Label>
                  <input
                    id={`label-${index}`}
                    type="text"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                    value={mapping.label || ''}
                    onChange={(e) => handleLabelChange(mapping.source, e.target.value)}
                    placeholder="Custom label (optional)"
                  />
                </div>
              )}
              
              {mapping.target !== 'other' && <div></div>}
            </div>
          ))}
          
          {error && (
            <div className="flex items-center gap-2 text-destructive text-sm mt-4">
              <AlertCircleIcon className="h-4 w-4" />
              <span>{error}</span>
            </div>
          )}
          
          <div className="bg-muted p-3 rounded text-sm space-y-1">
            <p className="font-medium">Required Columns:</p>
            <ul className="list-disc list-inside text-muted-foreground">
              <li>Case ID: Unique identifier for each process instance/case</li>
              <li>Activity: The name of the activity/task performed</li>
              <li>Timestamp: When the activity occurred</li>
            </ul>
          </div>
        </div>
      </CardContent>
      <CardFooter className="flex justify-between">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={handleSubmit}>
          Apply Mapping
        </Button>
      </CardFooter>
    </Card>
  );
};

export default ColumnMapping;

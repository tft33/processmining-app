
import React, { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { extractVariants, getActivityColors, formatDuration, calculateCaseDurations } from "@/utils/processData";
import { EventLogEntry, Variant, ActivityColor } from "@/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InfoIcon, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface VariantsProps {
  eventLog: EventLogEntry[];
}

const Variants: React.FC<VariantsProps> = ({ eventLog }) => {
  const [variants, setVariants] = useState<Variant[]>([]);
  const [activityColors, setActivityColors] = useState<ActivityColor[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortField, setSortField] = useState<'count' | 'percentage' | 'avgDuration' | 'stdDevDuration'>('count');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  
  useEffect(() => {
    setLoading(true);
    
    try {
      // Get all unique activities for consistent coloring
      const colors = getActivityColors(eventLog);
      setActivityColors(colors);
      
      // Calculate durations for all cases
      const caseDurations = calculateCaseDurations(eventLog);
      const caseMap = new Map<string, number>();
      caseDurations.forEach(item => {
        caseMap.set(item.caseId, item.duration);
      });
      
      // Extract variants with durations
      let allVariants = extractVariants(eventLog);
      
      // Group cases by variant
      const casesByVariant = new Map<number, string[]>();
      const caseVariantMap = new Map<string, string[]>();
      
      eventLog.forEach(entry => {
        if (!caseVariantMap.has(entry.caseId)) {
          caseVariantMap.set(entry.caseId, []);
        }
        caseVariantMap.get(entry.caseId)?.push(entry.activity);
      });
      
      // Find variant for each case
      caseVariantMap.forEach((activities, caseId) => {
        const variantPath = activities.join(",");
        const variant = allVariants.find(v => v.path.join(",") === variantPath);
        if (variant) {
          if (!casesByVariant.has(variant.id)) {
            casesByVariant.set(variant.id, []);
          }
          casesByVariant.get(variant.id)?.push(caseId);
        }
      });
      
      // Calculate avg and std dev duration for each variant
      allVariants = allVariants.map(variant => {
        const cases = casesByVariant.get(variant.id) || [];
        const durations = cases.map(caseId => caseMap.get(caseId) || 0);
        
        const avgDuration = durations.length 
          ? durations.reduce((sum, duration) => sum + duration, 0) / durations.length 
          : 0;
        
        const variance = durations.length 
          ? durations.reduce((sum, duration) => sum + Math.pow(duration - avgDuration, 2), 0) / durations.length 
          : 0;
        
        const stdDevDuration = Math.sqrt(variance);
        
        return {
          ...variant,
          avgDuration,
          stdDevDuration
        };
      });
      
      // Re-number variants based on case count
      allVariants.sort((a, b) => b.count - a.count);
      allVariants = allVariants.map((variant, index) => ({
        ...variant,
        id: index + 1
      }));
      
      setVariants(allVariants);
    } catch (error) {
      console.error("Error extracting variants:", error);
    } finally {
      setLoading(false);
    }
  }, [eventLog]);
  
  const toggleSort = (field: 'count' | 'percentage' | 'avgDuration' | 'stdDevDuration') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };
  
  const sortedVariants = useMemo(() => {
    return [...variants].sort((a, b) => {
      let comparison = 0;
      
      if (sortField === 'count') {
        comparison = a.count - b.count;
      } else if (sortField === 'percentage') {
        comparison = a.percentage - b.percentage;
      } else if (sortField === 'avgDuration') {
        comparison = (a.avgDuration || 0) - (b.avgDuration || 0);
      } else if (sortField === 'stdDevDuration') {
        comparison = (a.stdDevDuration || 0) - (b.stdDevDuration || 0);
      }
      
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [variants, sortField, sortDirection]);
  
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="loading-spinner mb-4">
          <div></div>
          <div></div>
          <div></div>
          <div></div>
          <div></div>
        </div>
      </div>
    );
  }
  
  return (
    <Card className="shadow-md animate-fade-in">
      <CardHeader>
        <CardTitle>Process Variants</CardTitle>
        <CardDescription>Different paths cases take through the process</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-6">
          <h3 className="text-sm font-medium mb-2">Activity Legend</h3>
          <div className="flex flex-wrap gap-2">
            {activityColors.map((item) => (
              <div key={item.activity} className="flex items-center gap-1.5">
                <div 
                  className="w-3 h-3 rounded-sm" 
                  style={{ backgroundColor: item.color }} 
                />
                <span className="text-xs">
                  <span className="font-medium">{item.abbreviation}</span> - {item.activity}
                </span>
              </div>
            ))}
          </div>
        </div>
        
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Variant</TableHead>
              <TableHead>Activities</TableHead>
              <TableHead>
                <Button 
                  variant="ghost" 
                  onClick={() => toggleSort('count')}
                  className="font-medium flex items-center gap-1 px-2"
                >
                  Cases
                  {sortField === 'count' && (
                    <ArrowUpDown className="h-3 w-3" />
                  )}
                </Button>
              </TableHead>
              <TableHead>
                <Button 
                  variant="ghost" 
                  onClick={() => toggleSort('percentage')}
                  className="font-medium flex items-center gap-1 px-2"
                >
                  Percentage
                  {sortField === 'percentage' && (
                    <ArrowUpDown className="h-3 w-3" />
                  )}
                </Button>
              </TableHead>
              <TableHead>
                <Button 
                  variant="ghost" 
                  onClick={() => toggleSort('avgDuration')}
                  className="font-medium flex items-center gap-1 px-2"
                >
                  Avg. Duration
                  {sortField === 'avgDuration' && (
                    <ArrowUpDown className="h-3 w-3" />
                  )}
                </Button>
              </TableHead>
              <TableHead>
                <Button 
                  variant="ghost" 
                  onClick={() => toggleSort('stdDevDuration')}
                  className="font-medium flex items-center gap-1 px-2"
                >
                  Std. Deviation
                  {sortField === 'stdDevDuration' && (
                    <ArrowUpDown className="h-3 w-3" />
                  )}
                </Button>
              </TableHead>
              <TableHead>Path</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedVariants.map((variant) => (
              <TableRow key={variant.id}>
                <TableCell className="font-medium">Variant {variant.id}</TableCell>
                <TableCell>{variant.path.length} events</TableCell>
                <TableCell>{variant.count} cases</TableCell>
                <TableCell>{variant.percentage.toFixed(2)}%</TableCell>
                <TableCell>{formatDuration(variant.avgDuration || 0)}</TableCell>
                <TableCell>{formatDuration(variant.stdDevDuration || 0)}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {variant.path.map((activity, index) => {
                      const activityInfo = activityColors.find(ac => ac.activity === activity);
                      return (
                        <Badge
                          key={`${variant.id}-${index}`}
                          className="px-1.5 py-0.5"
                          style={{ 
                            backgroundColor: activityInfo?.color || "#888",
                            color: "white" 
                          }}
                          title={activity}
                        >
                          {activityInfo?.abbreviation || activity.substring(0, 3)}
                        </Badge>
                      );
                    })}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        
        {variants.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <InfoIcon className="h-12 w-12 mb-2 opacity-20" />
            <p>No variants found in the event log.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default Variants;

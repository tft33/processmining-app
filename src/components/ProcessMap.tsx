
import React, { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  ZoomInIcon, 
  ZoomOutIcon, 
  RefreshCwIcon, 
  DownloadIcon, 
  ArrowDownIcon, 
  ArrowRightIcon,
  FilterIcon,
  LayersIcon,
  SlidersHorizontalIcon
} from "lucide-react";
import { ProcessMap as ProcessMapType, ProcessNode, ProcessEdge, Variant, ActivityColor } from "@/types";
import { 
  generateProcessMap, 
  extractVariants, 
  getActivityColors,
  filterProcessMapByVariants,
  filterProcessMapByActivities
} from "@/utils/processData";
import { EventLogEntry } from "@/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";

interface ProcessMapProps {
  eventLog: EventLogEntry[];
}

type FlowDirection = "top-to-bottom" | "left-to-right";

const ProcessMap: React.FC<ProcessMapProps> = ({ eventLog }) => {
  const [processMap, setProcessMap] = useState<ProcessMapType | null>(null);
  const [originalMap, setOriginalMap] = useState<ProcessMapType | null>(null);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [svgContent, setSvgContent] = useState("");
  const [flowDirection, setFlowDirection] = useState<FlowDirection>("top-to-bottom");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [selectedVariants, setSelectedVariants] = useState<number[]>([]);
  const [activityColors, setActivityColors] = useState<ActivityColor[]>([]);
  const [selectedActivities, setSelectedActivities] = useState<string[]>([]);
  const [pathThreshold, setPathThreshold] = useState(0);
  const [maxPathCount, setMaxPathCount] = useState(0);

  const NODE_RADIUS = 20; // Smaller nodes
  
  const NODE_COLORS = {
    start: "#22c55e", // Green
    activity: "#3b82f6", // Blue
    end: "#ef4444", // Red
  };
  
  useEffect(() => {
    setLoading(true);
    
    try {
      // Extract variants first for filtering
      const extractedVariants = extractVariants(eventLog);
      
      // Sort by count (most frequent first)
      extractedVariants.sort((a, b) => b.count - a.count);
      
      // Set numbered variants
      const numberedVariants = extractedVariants.map((v, index) => ({
        ...v,
        id: index + 1
      }));
      
      setVariants(numberedVariants);
      
      // By default, select top 10 variants
      const topVariantIds = numberedVariants.slice(0, 10).map(v => v.id);
      setSelectedVariants(topVariantIds);
      
      // Get consistent activity colors and abbreviations
      const colors = getActivityColors(eventLog);
      setActivityColors(colors);
      
      // Generate full process map with variant info
      const fullMap = generateProcessMap(eventLog, numberedVariants);
      setOriginalMap(fullMap);
      
      // Find the maximum path count for threshold
      const maxCount = Math.max(...fullMap.edges.map(edge => edge.count));
      setMaxPathCount(maxCount);
      setPathThreshold(0); // Default to showing all paths
      
      // By default, select all activities
      const allActivities = Array.from(new Set(eventLog.map(e => e.activity)));
      setSelectedActivities(allActivities);
    } catch (error) {
      console.error("Error generating initial process map data:", error);
    } finally {
      setLoading(false);
    }
  }, [eventLog]);
  
  // Effect to handle filtering and map generation
  useEffect(() => {
    if (!originalMap) return;
    
    try {
      setLoading(true);
      
      // Apply variant filtering
      let filteredMap = filterProcessMapByVariants(originalMap, selectedVariants);
      
      // Apply activity filtering
      filteredMap = filterProcessMapByActivities(filteredMap, selectedActivities);
      
      // Apply path threshold filtering
      if (pathThreshold > 0) {
        filteredMap = {
          ...filteredMap,
          edges: filteredMap.edges.filter(edge => edge.count >= pathThreshold)
        };
      }
      
      // Topological sort and positioning
      const positionedMap = positionNodesTopological(filteredMap, flowDirection);
      
      setProcessMap(positionedMap);
      
      // Generate SVG
      const svgOutput = generateSvg(positionedMap);
      setSvgContent(svgOutput);
    } catch (error) {
      console.error("Error filtering process map:", error);
    } finally {
      setLoading(false);
    }
  }, [originalMap, selectedVariants, selectedActivities, pathThreshold, flowDirection, dimensions.width, dimensions.height, zoom]);
  
  // Calculate edge width based on count
  const calculateEdgeWidth = (count: number, maxCount: number) => {
    const minWidth = 1;
    const maxWidth = 6;
    if (maxCount === 0) return minWidth;
    return minWidth + ((count / maxCount) * (maxWidth - minWidth));
  };
  
  // Calculate node radius based on count
  const calculateNodeRadius = (count: number, maxCount: number) => {
    const minRadius = NODE_RADIUS;
    const maxRadius = NODE_RADIUS * 1.5;
    if (maxCount === 0) return minRadius;
    return minRadius + ((count / maxCount) * (maxRadius - minRadius));
  };
  
  // Generate SVG content
  const generateSvg = (map: ProcessMapType) => {
    // Find max counts for scaling
    const maxNodeCount = Math.max(...map.nodes.map(node => node.count));
    const maxEdgeCount = Math.max(...map.edges.map(edge => edge.count));
    
    const svgWidth = dimensions.width;
    const svgHeight = dimensions.height;
    
    // Draw edges first (so they appear behind nodes)
    let edgesSvg = "";
    map.edges.forEach(edge => {
      const source = map.nodes.find(node => node.id === edge.source);
      const target = map.nodes.find(node => node.id === edge.target);
      
      if (!source || !target || source.x === undefined || source.y === undefined || 
          target.x === undefined || target.y === undefined) {
        return;
      }
      
      const sourceRadius = calculateNodeRadius(source.count, maxNodeCount);
      const targetRadius = calculateNodeRadius(target.count, maxNodeCount);
      
      // Calculate control points for bezier curve
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      
      // Adjust start and end points to be on the edge of the nodes
      const distance = Math.sqrt(dx * dx + dy * dy);
      const sourceAngle = Math.atan2(dy, dx);
      const targetAngle = Math.atan2(-dy, -dx);
      
      const sourceX = source.x + Math.cos(sourceAngle) * sourceRadius;
      const sourceY = source.y + Math.sin(sourceAngle) * sourceRadius;
      const targetX = target.x + Math.cos(targetAngle) * targetRadius;
      const targetY = target.y + Math.sin(targetAngle) * targetRadius;
      
      // Control points for the bezier curve
      let controlPointX, controlPointY;
      
      if (flowDirection === "top-to-bottom") {
        // For top-to-bottom, control point should be below the source
        controlPointX = (sourceX + targetX) / 2;
        controlPointY = sourceY + distance * 0.5;
      } else {
        // For left-to-right, control point should be to the right of the source
        controlPointX = sourceX + distance * 0.5;
        controlPointY = (sourceY + targetY) / 2;
      }
      
      // Edge path
      const edgePath = `M${sourceX},${sourceY} Q${controlPointX},${controlPointY} ${targetX},${targetY}`;
      
      const edgeWidth = calculateEdgeWidth(edge.count, maxEdgeCount);
      const opacity = 0.7; // Higher opacity
      
      // Add arrowhead
      const arrowLength = 8;
      const arrowWidth = 5;
      
      // Calculate the angle of the line at the target point
      const endPointAngle = Math.atan2(targetY - controlPointY, targetX - controlPointX);
      
      const arrowPoint1X = targetX - arrowLength * Math.cos(endPointAngle) + arrowWidth * Math.sin(endPointAngle);
      const arrowPoint1Y = targetY - arrowLength * Math.sin(endPointAngle) - arrowWidth * Math.cos(endPointAngle);
      
      const arrowPoint2X = targetX - arrowLength * Math.cos(endPointAngle) - arrowWidth * Math.sin(endPointAngle);
      const arrowPoint2Y = targetY - arrowLength * Math.sin(endPointAngle) + arrowWidth * Math.cos(endPointAngle);
      
      // Use the edge's color or default to a color based on source node type
      const edgeColor = edge.color || "#3b82f6";
      
      // Add edge to SVG
      edgesSvg += `
        <path d="${edgePath}" stroke="${edgeColor}" stroke-width="${edgeWidth}" fill="none" 
              opacity="${opacity}" class="process-edge" />
        <polygon points="${targetX},${targetY} ${arrowPoint1X},${arrowPoint1Y} ${arrowPoint2X},${arrowPoint2Y}" 
                fill="${edgeColor}" opacity="${opacity}" />
        <text x="${(sourceX + targetX) / 2 + 5}" y="${(sourceY + targetY) / 2 - 5}" 
              text-anchor="middle" font-size="10" fill="#374151" dy="-10">
          <tspan x="${(sourceX + targetX) / 2}" dy="0">${edge.count}</tspan>
        </text>
      `;
    });
    
    // Draw nodes
    let nodesSvg = "";
    map.nodes.forEach(node => {
      if (node.x === undefined || node.y === undefined) return;
      
      const radius = calculateNodeRadius(node.count, maxNodeCount);
      const nodeColor = node.color || NODE_COLORS[node.type];
      
      // Label placement based on flow direction
      let labelX, labelY;
      
      if (flowDirection === "top-to-bottom") {
        labelX = node.x + radius + 10;
        labelY = node.y;
      } else {
        labelX = node.x;
        labelY = node.y + radius + 15;
      }
      
      const activityInfo = activityColors.find(a => a.activity === node.label);
      const nodeLabel = node.type === 'activity' && activityInfo 
        ? activityInfo.abbreviation 
        : node.type === 'activity' 
          ? node.label.substring(0, 3) 
          : node.label.substring(0, 1);
      
      nodesSvg += `
        <g class="process-node" transform="translate(${node.x},${node.y})">
          <circle cx="0" cy="0" r="${radius}" fill="${nodeColor}" opacity="0.8" stroke="#ffffff" stroke-width="1" />
          <text x="0" y="0" text-anchor="middle" dominant-baseline="middle" 
                font-size="${node.type === 'activity' ? '10' : '8'}" fill="white" font-weight="bold">
            ${nodeLabel}
          </text>
        </g>
        <text x="${labelX}" y="${labelY}" 
              text-anchor="${flowDirection === "top-to-bottom" ? "start" : "middle"}" 
              dominant-baseline="middle" font-size="12" fill="#374151" font-weight="${node.type === 'activity' ? 'normal' : 'bold'}">
          ${node.label}
          <tspan x="${labelX}" dy="14" font-size="10" fill="#6b7280">${node.count}</tspan>
        </text>
      `;
    });
    
    return `
      <svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="drop-shadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="1" dy="1" stdDeviation="2" flood-opacity="0.2" />
          </filter>
        </defs>
        <g transform="scale(${zoom}) translate(${svgWidth * 0.1 / zoom}, ${svgHeight * 0.1 / zoom})">
          <rect x="0" y="0" width="${svgWidth * 0.8 / zoom}" height="${svgHeight * 0.8 / zoom}" fill="transparent" />
          ${edgesSvg}
          ${nodesSvg}
        </g>
      </svg>
    `;
  };
  
  // Position nodes using topological sort
  const positionNodesTopological = (map: ProcessMapType, direction: FlowDirection): ProcessMapType => {
    const { nodes, edges } = map;
    const nodesClone = structuredClone(nodes);
    
    // Create adjacency list
    const adjacencyList: Record<string, string[]> = {};
    edges.forEach(edge => {
      if (!adjacencyList[edge.source]) {
        adjacencyList[edge.source] = [];
      }
      adjacencyList[edge.source].push(edge.target);
    });
    
    // Find start and end nodes
    const startNode = nodesClone.find(node => node.type === 'start');
    const endNode = nodesClone.find(node => node.type === 'end');
    
    if (!startNode || !endNode) return map;
    
    // Perform topological sort
    const visited = new Set<string>();
    const temporaryVisited = new Set<string>();
    const topologicalOrder: string[] = [];
    
    function dfs(nodeId: string) {
      if (temporaryVisited.has(nodeId)) return; // Cycle detected, skip
      if (visited.has(nodeId)) return;
      
      temporaryVisited.add(nodeId);
      
      const neighbors = adjacencyList[nodeId] || [];
      for (const neighborId of neighbors) {
        dfs(neighborId);
      }
      
      temporaryVisited.delete(nodeId);
      visited.add(nodeId);
      topologicalOrder.unshift(nodeId);
    }
    
    // Start DFS from all nodes to handle disconnected graph
    nodesClone.forEach(node => {
      if (!visited.has(node.id)) {
        dfs(node.id);
      }
    });
    
    // Assign topological levels
    const topologicalLevels: Record<string, number> = {};
    topologicalOrder.forEach((nodeId, index) => {
      topologicalLevels[nodeId] = index;
      
      // Update the node object with its level
      const node = nodesClone.find(n => n.id === nodeId);
      if (node) {
        node.topologicalLevel = index;
      }
    });
    
    // Group nodes by their topological level
    const nodesByLevel: Record<number, ProcessNode[]> = {};
    nodesClone.forEach(node => {
      const level = node.topologicalLevel !== undefined ? node.topologicalLevel : 0;
      if (!nodesByLevel[level]) {
        nodesByLevel[level] = [];
      }
      nodesByLevel[level].push(node);
    });
    
    // Calculate maximum level
    const maxLevel = Object.keys(nodesByLevel).length > 0 
      ? Math.max(...Object.keys(nodesByLevel).map(k => parseInt(k)))
      : 0;
    
    // Position nodes based on their topological levels
    const levelSpacing = direction === "top-to-bottom" 
      ? dimensions.height * 0.7 / (maxLevel + 1) 
      : dimensions.width * 0.7 / (maxLevel + 1);
    
    Object.entries(nodesByLevel).forEach(([levelStr, levelNodes]) => {
      const level = parseInt(levelStr);
      const nodesCount = levelNodes.length;
      
      if (direction === "top-to-bottom") {
        // For top-to-bottom layout
        const centerX = dimensions.width * 0.4;
        const yPosition = level * levelSpacing + 50;
        
        levelNodes.forEach((node, index) => {
          const xSpacing = dimensions.width * 0.6 / (nodesCount + 1);
          const xPosition = centerX + (index - (nodesCount - 1) / 2) * xSpacing;
          
          // Special case for start and end nodes
          if (node.type === 'start') {
            node.x = centerX;
            node.y = 50;
          } else if (node.type === 'end') {
            node.x = centerX;
            node.y = (maxLevel + 1) * levelSpacing + 50;
          } else {
            node.x = xPosition;
            node.y = yPosition;
          }
        });
      } else {
        // For left-to-right layout
        const centerY = dimensions.height * 0.4;
        const xPosition = level * levelSpacing + 50;
        
        levelNodes.forEach((node, index) => {
          const ySpacing = dimensions.height * 0.6 / (nodesCount + 1);
          const yPosition = centerY + (index - (nodesCount - 1) / 2) * ySpacing;
          
          // Special case for start and end nodes
          if (node.type === 'start') {
            node.x = 50;
            node.y = centerY;
          } else if (node.type === 'end') {
            node.x = (maxLevel + 1) * levelSpacing + 50;
            node.y = centerY;
          } else {
            node.x = xPosition;
            node.y = yPosition;
          }
        });
      }
    });
    
    return { nodes: nodesClone, edges };
  };
  
  // Update dimensions on window resize
  useEffect(() => {
    const updateDimensions = () => {
      const container = document.getElementById("process-map-container");
      if (container) {
        setDimensions({
          width: container.clientWidth,
          height: container.clientHeight,
        });
      }
    };
    
    updateDimensions();
    window.addEventListener("resize", updateDimensions);
    
    return () => {
      window.removeEventListener("resize", updateDimensions);
    };
  }, []);
  
  // Handle zoom in
  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 0.2, 2));
  };
  
  // Handle zoom out
  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 0.2, 0.5));
  };
  
  // Reset zoom
  const handleReset = () => {
    setZoom(1);
  };
  
  // Handle direction change
  const handleDirectionChange = (value: string) => {
    setFlowDirection(value as FlowDirection);
  };
  
  // Download SVG
  const downloadSvg = () => {
    if (!svgContent) return;
    
    const blob = new Blob([svgContent], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    link.download = "process_map.svg";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
  };
  
  // Toggle variant selection
  const toggleVariant = (variantId: number) => {
    setSelectedVariants(prev => 
      prev.includes(variantId)
        ? prev.filter(id => id !== variantId)
        : [...prev, variantId]
    );
  };
  
  // Toggle activity selection
  const toggleActivity = (activity: string) => {
    setSelectedActivities(prev => 
      prev.includes(activity)
        ? prev.filter(a => a !== activity)
        : [...prev, activity]
    );
  };
  
  // Select top N variants
  const selectTopVariants = (count: number) => {
    const topIds = variants.slice(0, count).map(v => v.id);
    setSelectedVariants(topIds);
  };
  
  // Select all activities
  const selectAllActivities = () => {
    setSelectedActivities(activityColors.map(a => a.activity));
  };
  
  // Clear all activities
  const clearAllActivities = () => {
    setSelectedActivities([]);
  };
  
  // Get activities sorted by count
  const sortedActivities = useMemo(() => {
    if (!originalMap) return [];
    
    return originalMap.nodes
      .filter(node => node.type === 'activity')
      .sort((a, b) => b.count - a.count);
  }, [originalMap]);
  
  return (
    <Card className="flex-1 shadow-md overflow-hidden animate-fade-in">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Process Map</CardTitle>
            <CardDescription>
              Visual representation of your process flow
            </CardDescription>
          </div>
          <div className="flex gap-2 items-center">
            {/* Variant Filter */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <LayersIcon className="h-4 w-4" />
                  <span>Variants</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-4">
                <h3 className="font-medium mb-2">Variant Filter</h3>
                <div className="flex justify-between mb-2">
                  <Button variant="outline" size="sm" onClick={() => selectTopVariants(10)}>Top 10</Button>
                  <Button variant="outline" size="sm" onClick={() => selectTopVariants(variants.length)}>All</Button>
                  <Button variant="outline" size="sm" onClick={() => setSelectedVariants([])}>None</Button>
                </div>
                <Separator className="my-3" />
                <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                  {variants.map((variant) => (
                    <div key={variant.id} className="flex items-start gap-2">
                      <Checkbox 
                        id={`variant-${variant.id}`}
                        checked={selectedVariants.includes(variant.id)}
                        onCheckedChange={() => toggleVariant(variant.id)}
                      />
                      <div className="flex flex-col">
                        <Label 
                          htmlFor={`variant-${variant.id}`}
                          className="text-sm font-medium leading-none cursor-pointer"
                        >
                          Variant {variant.id} ({variant.count} cases)
                        </Label>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {variant.path.map((activity, index) => {
                            const activityInfo = activityColors.find(ac => ac.activity === activity);
                            return (
                              <Badge
                                key={`${variant.id}-${index}`}
                                className="h-4 px-1"
                                style={{ 
                                  backgroundColor: activityInfo?.color || "#888",
                                  color: "white" 
                                }}
                              >
                                {activityInfo?.abbreviation || activity.substring(0, 3)}
                              </Badge>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            
            {/* Activity Filter */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <FilterIcon className="h-4 w-4" />
                  <span>Activities</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-4">
                <h3 className="font-medium mb-2">Activity Filter</h3>
                <div className="flex justify-between mb-2">
                  <Button variant="outline" size="sm" onClick={selectAllActivities}>All</Button>
                  <Button variant="outline" size="sm" onClick={clearAllActivities}>None</Button>
                </div>
                <Separator className="my-3" />
                <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                  {sortedActivities.map((node) => (
                    <div key={node.id} className="flex items-center gap-2">
                      <Checkbox 
                        id={`activity-${node.id}`}
                        checked={selectedActivities.includes(node.id)}
                        onCheckedChange={() => toggleActivity(node.id)}
                      />
                      <Label 
                        htmlFor={`activity-${node.id}`}
                        className="flex items-center gap-2 text-sm cursor-pointer"
                      >
                        <div 
                          className="w-3 h-3 rounded-sm" 
                          style={{ 
                            backgroundColor: activityColors.find(ac => ac.activity === node.id)?.color || "#3b82f6" 
                          }} 
                        />
                        <span>{node.label}</span>
                        <span className="text-muted-foreground">({node.count})</span>
                      </Label>
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            
            {/* Path Filter */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <SlidersHorizontalIcon className="h-4 w-4" />
                  <span>Paths</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-4">
                <h3 className="font-medium mb-2">Path Frequency Threshold</h3>
                <div className="space-y-4">
                  <Slider
                    value={[pathThreshold]}
                    max={maxPathCount}
                    step={1}
                    onValueChange={(value) => setPathThreshold(value[0])}
                  />
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Min: 0</span>
                    <span>Current: {pathThreshold}</span>
                    <span>Max: {maxPathCount}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Only show paths with at least {pathThreshold} cases
                  </p>
                </div>
              </PopoverContent>
            </Popover>
            
            {/* Flow Direction */}
            <Select
              value={flowDirection}
              onValueChange={handleDirectionChange}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="top-to-bottom" className="flex items-center gap-2">
                  <ArrowDownIcon className="h-4 w-4" />
                  <span>Top to Bottom</span>
                </SelectItem>
                <SelectItem value="left-to-right" className="flex items-center gap-2">
                  <ArrowRightIcon className="h-4 w-4" />
                  <span>Left to Right</span>
                </SelectItem>
              </SelectContent>
            </Select>
            
            {/* Zoom Controls */}
            <Button variant="outline" size="icon" onClick={handleZoomOut}>
              <ZoomOutIcon className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={handleZoomIn}>
              <ZoomInIcon className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={handleReset}>
              <RefreshCwIcon className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={downloadSvg}>
              <DownloadIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div 
          id="process-map-container"
          className="w-full h-[calc(100vh-13rem)] overflow-hidden flex items-center justify-center"
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="loading-spinner mb-4">
                <div></div>
                <div></div>
                <div></div>
                <div></div>
                <div></div>
              </div>
              <p className="text-muted-foreground">Generating process map...</p>
            </div>
          ) : processMap?.nodes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <p>No nodes to display with current filters.</p>
              <Button variant="outline" className="mt-4" onClick={() => {
                selectAllActivities();
                selectTopVariants(variants.length);
                setPathThreshold(0);
              }}>
                Reset Filters
              </Button>
            </div>
          ) : (
            <div className="w-full h-full overflow-auto" dangerouslySetInnerHTML={{ __html: svgContent }} />
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default ProcessMap;

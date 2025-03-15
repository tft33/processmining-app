
import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ZoomInIcon, ZoomOutIcon, RefreshCwIcon, DownloadIcon, ArrowDownIcon, ArrowRightIcon } from "lucide-react";
import { ProcessMap as ProcessMapType, ProcessNode, ProcessEdge } from "@/types";
import { generateProcessMap } from "@/utils/processData";
import { EventLogEntry } from "@/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ProcessMapProps {
  eventLog: EventLogEntry[];
}

type FlowDirection = "top-to-bottom" | "left-to-right";

const ProcessMap: React.FC<ProcessMapProps> = ({ eventLog }) => {
  const [processMap, setProcessMap] = useState<ProcessMapType | null>(null);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [svgContent, setSvgContent] = useState("");
  const [flowDirection, setFlowDirection] = useState<FlowDirection>("top-to-bottom");

  const NODE_RADIUS = 20; // Smaller nodes
  
  const NODE_COLORS = {
    start: "#22c55e", // Green
    activity: "#3b82f6", // Blue
    end: "#ef4444", // Red
  };
  
  // A list of distinct colors for different paths
  const PATH_COLORS = [
    "#3b82f6", // blue
    "#8b5cf6", // purple
    "#ec4899", // pink
    "#22c55e", // green
    "#f59e0b", // amber
    "#06b6d4", // cyan
    "#ef4444", // red
    "#14b8a6", // teal
    "#f97316", // orange
    "#a855f7", // violet
  ];
  
  const calculateEdgeWidth = (count: number, maxCount: number) => {
    const minWidth = 1;
    const maxWidth = 6;
    if (maxCount === 0) return minWidth;
    return minWidth + ((count / maxCount) * (maxWidth - minWidth));
  };
  
  const calculateNodeRadius = (count: number, maxCount: number) => {
    const minRadius = NODE_RADIUS;
    const maxRadius = NODE_RADIUS * 1.5;
    if (maxCount === 0) return minRadius;
    return minRadius + ((count / maxCount) * (maxRadius - minRadius));
  };

  useEffect(() => {
    setLoading(true);
    
    try {
      const map = generateProcessMap(eventLog);
      
      // Assign colors to paths based on activity sequences
      const coloredMap = assignColorsToPathways(map);
      
      // Position nodes in a more readable layout
      const positionedMap = positionNodes(coloredMap, flowDirection);
      
      setProcessMap(positionedMap);
      
      // Find max counts for scaling
      const maxNodeCount = Math.max(...positionedMap.nodes.map(node => node.count));
      const maxEdgeCount = Math.max(...positionedMap.edges.map(edge => edge.count));
      
      // Generate SVG
      const svgWidth = dimensions.width;
      const svgHeight = dimensions.height;
      
      // Draw edges first (so they appear behind nodes)
      let edgesSvg = "";
      positionedMap.edges.forEach(edge => {
        const source = positionedMap.nodes.find(node => node.id === edge.source);
        const target = positionedMap.nodes.find(node => node.id === edge.target);
        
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
      positionedMap.nodes.forEach(node => {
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
        
        nodesSvg += `
          <g class="process-node" transform="translate(${node.x},${node.y})">
            <circle cx="0" cy="0" r="${radius}" fill="${nodeColor}" opacity="0.8" stroke="#ffffff" stroke-width="1" />
            <text x="0" y="0" text-anchor="middle" dominant-baseline="middle" 
                  font-size="${node.type === 'activity' ? '10' : '8'}" fill="white" font-weight="bold">
              ${node.type === 'activity' ? node.label.substring(0, 3) : node.label.substring(0, 1)}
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
      
      const svg = `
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
      
      setSvgContent(svg);
    } catch (error) {
      console.error("Error generating process map:", error);
    } finally {
      setLoading(false);
    }
  }, [eventLog, dimensions.width, dimensions.height, zoom, flowDirection]);
  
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
  
  // Position nodes in a readable layout
  const positionNodes = (map: ProcessMapType, direction: FlowDirection): ProcessMapType => {
    const { nodes, edges } = map;
    const nodesToPosition = [...nodes];
    
    // Create a map for quick node lookup
    const nodeMap: Record<string, ProcessNode> = {};
    nodesToPosition.forEach(node => {
      nodeMap[node.id] = node;
    });
    
    // Identify the startNode and endNode
    const startNode = nodesToPosition.find(node => node.type === 'start');
    const endNode = nodesToPosition.find(node => node.type === 'end');
    
    if (!startNode || !endNode) return map;
    
    // Create an adjacency list to represent the graph
    const adjacencyList: Record<string, string[]> = {};
    edges.forEach(edge => {
      if (!adjacencyList[edge.source]) {
        adjacencyList[edge.source] = [];
      }
      adjacencyList[edge.source].push(edge.target);
    });
    
    // Identify levels of nodes using breadth-first search from the start node
    const levels: Record<string, number> = {};
    const queue: { nodeId: string, level: number }[] = [{ nodeId: startNode.id, level: 0 }];
    const visited = new Set<string>();
    
    while (queue.length > 0) {
      const { nodeId, level } = queue.shift()!;
      
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);
      
      levels[nodeId] = level;
      
      if (adjacencyList[nodeId]) {
        adjacencyList[nodeId].forEach(targetId => {
          if (!visited.has(targetId)) {
            queue.push({ nodeId: targetId, level: level + 1 });
          }
        });
      }
    }
    
    // Calculate max level
    const maxLevel = Math.max(...Object.values(levels));
    
    // Group nodes by level
    const nodesByLevel: Record<number, ProcessNode[]> = {};
    nodesToPosition.forEach(node => {
      const level = levels[node.id] !== undefined ? levels[node.id] : maxLevel;
      if (!nodesByLevel[level]) {
        nodesByLevel[level] = [];
      }
      nodesByLevel[level].push(node);
    });
    
    // Position nodes based on their levels
    const levelSpacing = direction === "top-to-bottom" ? dimensions.height * 0.7 / (maxLevel + 1) : dimensions.width * 0.7 / (maxLevel + 1);
    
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
    
    return { nodes: nodesToPosition, edges };
  };
  
  // Assign colors to different paths
  const assignColorsToPathways = (map: ProcessMapType): ProcessMapType => {
    const edges = [...map.edges];
    const nodes = [...map.nodes];
    
    // First, identify all paths from start to end
    const startNode = nodes.find(node => node.type === 'start');
    const endNode = nodes.find(node => node.type === 'end');
    
    if (!startNode || !endNode) return map;
    
    // Create adjacency list for graph traversal
    const adjacencyList: Record<string, { targetId: string, edgeId: string }[]> = {};
    edges.forEach(edge => {
      if (!adjacencyList[edge.source]) {
        adjacencyList[edge.source] = [];
      }
      adjacencyList[edge.source].push({ targetId: edge.target, edgeId: edge.id });
    });
    
    // Map to store colors for edges
    const edgeColors: Record<string, string> = {};
    
    // Find major paths
    const majorPaths: { path: string[], frequency: number }[] = [];
    
    // Helper function for DFS path finding
    const findPaths = (
      currentNode: string, 
      endNode: string, 
      currentPath: string[] = [], 
      visited: Set<string> = new Set(),
      pathEdges: string[] = []
    ) => {
      if (currentNode === endNode) {
        majorPaths.push({ 
          path: [...currentPath, endNode],
          frequency: Math.min(...pathEdges.map(edgeId => {
            const edge = edges.find(e => e.id === edgeId);
            return edge ? edge.count : 0;
          }))
        });
        return;
      }
      
      // Skip if already visited (to avoid cycles)
      if (visited.has(currentNode)) return;
      
      visited.add(currentNode);
      currentPath.push(currentNode);
      
      // Traverse all neighbors
      const neighbors = adjacencyList[currentNode] || [];
      for (const { targetId, edgeId } of neighbors) {
        findPaths(targetId, endNode, [...currentPath], new Set(visited), [...pathEdges, edgeId]);
      }
    };
    
    // Start path finding from start node
    findPaths(startNode.id, endNode.id);
    
    // Sort paths by frequency
    majorPaths.sort((a, b) => b.frequency - a.frequency);
    
    // Assign colors to top paths
    const topPaths = majorPaths.slice(0, PATH_COLORS.length);
    
    topPaths.forEach((pathInfo, index) => {
      const path = pathInfo.path;
      const color = PATH_COLORS[index % PATH_COLORS.length];
      
      // Assign color to each node and edge in the path
      for (let i = 0; i < path.length; i++) {
        const nodeId = path[i];
        const node = nodes.find(n => n.id === nodeId);
        if (node && node.type === 'activity') {
          node.color = color;
        }
        
        if (i < path.length - 1) {
          const sourceId = path[i];
          const targetId = path[i + 1];
          const edge = edges.find(e => e.source === sourceId && e.target === targetId);
          
          if (edge) {
            edge.color = color;
          }
        }
      }
    });
    
    return { nodes, edges };
  };
  
  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 0.2, 2));
  };
  
  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 0.2, 0.5));
  };
  
  const handleReset = () => {
    setZoom(1);
  };
  
  const handleDirectionChange = (value: string) => {
    setFlowDirection(value as FlowDirection);
  };
  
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
          ) : (
            <div className="w-full h-full overflow-auto" dangerouslySetInnerHTML={{ __html: svgContent }} />
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default ProcessMap;

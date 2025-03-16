# ProcessMiner

A powerful tool for visualizing and analyzing process event logs through interactive visualizations.

## Overview

ProcessMiner helps you understand and optimize your business processes by providing clear visualizations and metrics from your event log data. Upload your event logs and gain valuable insights through:

- **Process Maps**: Visualize the flow of activities and identify common paths
- **Metrics Dashboard**: Get key performance indicators about your process execution
- **Event Log Analysis**: Explore the raw event data with filtering and sorting capabilities
- **Variant Analysis**: Discover different process variants and their frequencies
- **Variant Clustering**: Group similar process variants to identify patterns

## Getting Started

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

```sh
# Step 1: Clone the repository
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory
cd process-visualizer-haven

# Step 3: Install the necessary dependencies
npm i

# Step 4: Start the development server with auto-reloading
npm run dev
```

## How to Use

1. **Upload Data**: Start by uploading your event log in CSV format
2. **Choose Visualization**: Select from different view modes in the navigation bar
3. **Explore Insights**: Interact with the visualizations to discover patterns
4. **Export Results**: Download your data or export visualizations as needed

## Technologies Used

This project is built with modern web technologies:

- **Vite**: Fast build tool and development server
- **TypeScript**: Type-safe JavaScript
- **React**: UI component library
- **shadcn-ui**: Beautiful UI components
- **Tailwind CSS**: Utility-first CSS framework
- **TanStack Query**: Data fetching and state management

## Deployment

You can deploy this application on any static site hosting service like:

- Netlify
- Vercel
- GitHub Pages
- AWS Amplify

Simply build the project with `npm run build` and deploy the resulting `/dist` directory.

## Contributing

Contributions are welcome! Feel free to open issues or submit pull requests to help improve ProcessMiner.

## License

This project is licensed under the MIT License - see the LICENSE file for details.

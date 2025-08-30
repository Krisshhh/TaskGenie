// Cache busting utility for development - DISABLED
(function() {
    'use strict';
    
    // All cache busting functions disabled to reduce server noise
    console.log('Cache busting disabled');
    
    // Initialize when DOM is ready - do nothing
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            // Do nothing
        });
    }

    // Global function to manually reload styles - disabled
    window.reloadStyles = function() {
        console.log('Manual style reload disabled');
    };

})();

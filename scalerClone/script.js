document.addEventListener('DOMContentLoaded', function() {
    // Basic scroll reveal implementation (for demonstration purposes)
    function revealElements() {
        const reveals = document.querySelectorAll(".feature-card");

        for (let i = 0; i < reveals.length; i++) {
            let windowHeight = window.innerHeight;
            let revealTop = reveals[i].getBoundingClientRect().top;
            let revealPoint = 150;

            if (revealTop < windowHeight - revealPoint) {
                reveals[i].classList.add('revealed');
            } else {
                reveals[i].classList.remove('revealed');
            }
        }
    }

    window.addEventListener('scroll', revealElements);
    revealElements(); // Call on load to reveal elements in view port

    // Example of adding a class to the program tabs on click, but leaving the actual functionality empty
    const programTabs = document.querySelectorAll(".program-tab");

    programTabs.forEach(tab => {
        tab.addEventListener('click', function() {
            // You can add active class to selected tab here, keeping it simple.
            console.log("tab clicked");
        });
    });
});

// Quick test to check email validation
const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;

const testEmails = [
    'abc@gmail.com',
    'test@example.com', 
    'user.name@domain.co.uk',
    'simple@test.org'
];

console.log('Email validation tests:');
testEmails.forEach(email => {
    console.log(`${email}: ${emailRegex.test(email) ? 'VALID' : 'INVALID'}`);
});

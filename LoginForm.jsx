
const handleSubmission = (event) => {
  event.preventDefault();
  console.log('Form submitted!');
};

form>onSubmit={handleSubmission}
  <label>Username:</label>
  <input type="text" />
  <br />
  <label>Password:</label>
  <input type="password" />
  <br />
  <button>Login</button>
</form>

